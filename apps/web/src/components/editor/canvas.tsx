"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { fabric as FabricNamespace } from "fabric";
import { Loader2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  CUSTOM_PROPS,
  SERIALIZE_PROPS,
  applyPrintClip,
  createGarmentImage,
  createShadingMap,
  enlivenDesign,
  installPrintShading,
  isPlaceholder,
  loadFabric,
  restorePlaceholders,
  resolveFontFamily,
  tintGarment,
  type DesignJson,
  type Fabric,
  type FontKey,
} from "@/lib/export";
import type { GarmentTemplate } from "@/lib/templates";
import { useEditor, type EditorSnapshot, type LayerInfo, type LayerKind } from "@/hooks/useEditor";
import { isAcceptedImage, newLayerId } from "./utils";

/** Logical-space resolution multiplier used for the on-screen garment raster. */
const GARMENT_RESOLUTION = 1.5;
const GUIDE_STROKE = "#71717A";

type DesignObject = FabricNamespace.Object & {
  tfId?: string;
  tfName?: string;
  tfFont?: string;
};

export type SelectionInfo = {
  count: number;
  id: string | null;
  kind: LayerKind | null;
  name: string;
  /** Top-left of the object's bounding box, relative to the print area's top-left (logical px). */
  x: number;
  y: number;
  angle: number;
  opacity: number;
  /** Size in print-area px (unrotated, aspect ratio locked). */
  width: number;
  height: number;
  /** A layer that failed to load; kept unchanged, can only be deleted. */
  placeholder: boolean;
  text?: {
    value: string;
    fontKey: FontKey;
    fontSize: number;
    fill: string;
    bold: boolean;
    italic: boolean;
    align: "left" | "center" | "right";
  };
};

export type SelectionPatch = Partial<{
  x: number;
  y: number;
  angle: number;
  opacity: number;
  /** New width in print-area px; height follows (aspect locked). */
  width: number;
  /** New height in print-area px; width follows (aspect locked). */
  height: number;
  text: string;
  fontKey: FontKey;
  fontSize: number;
  fill: string;
  bold: boolean;
  italic: boolean;
  align: "left" | "center" | "right";
}>;

export interface EditorApi {
  addText: () => void;
  addImage: (url: string, name: string) => Promise<void>;
  deleteSelected: () => void;
  duplicateSelected: () => void;
  bringForward: () => void;
  sendBackward: () => void;
  centerSelected: () => void;
  nudgeSelected: (dx: number, dy: number) => void;
  selectLayer: (id: string) => void;
  toggleLayerVisibility: (id: string) => void;
  moveLayer: (id: string, direction: "up" | "down") => void;
  updateSelected: (patch: SelectionPatch, opts?: { commit?: "now" | "debounced" | "none" }) => void;
  commitNow: () => void;
  setGarmentColor: (hex: string) => void;
  undo: () => void;
  redo: () => void;
  getDesignJson: () => DesignJson;
  hasSelection: () => boolean;
  /** Commit any pending edit and return the latest snapshot (null if the editor isn't usable). */
  flush: () => EditorSnapshot | null;
}

interface MockupCanvasProps {
  template: GarmentTemplate;
  initialJson: DesignJson | null;
  initialColor: string;
  /** Multiplier over the fit-to-viewport zoom. */
  zoomFactor: number;
  onReady?: () => void;
  /** Fatal: the editor could not start. It stays read-only so the stored design is never overwritten. */
  onError?: (message: string) => void;
  /** Non-fatal problems, e.g. layers that couldn't be loaded and are kept as placeholders. */
  onWarning?: (message: string) => void;
  onSelectionChange?: (info: SelectionInfo | null) => void;
  /** Files dropped onto the canvas; the parent decides how to store them. */
  onDropFiles?: (files: File[]) => void;
}

function layerKind(obj: FabricNamespace.Object): LayerKind {
  if (obj.type === "i-text" || obj.type === "text" || obj.type === "textbox") return "text";
  if (obj.type === "image") return "image";
  return "shape";
}

function layerName(obj: DesignObject): string {
  if (layerKind(obj) === "text") {
    const text = (obj as FabricNamespace.IText).text?.trim() || "Text";
    return text.length > 28 ? `${text.slice(0, 28)}…` : text;
  }
  return obj.tfName || (layerKind(obj) === "image" ? "Image" : "Shape");
}

/** Shrink a text object (never grow it) so its rendered width fits inside the print area. */
function fitTextToArea(obj: FabricNamespace.Object, area: { width: number }) {
  if (obj.type !== "i-text" && obj.type !== "text" && obj.type !== "textbox") return;
  const max = area.width * 0.95;
  const width = obj.getScaledWidth();
  if (width > max && width > 0) {
    const s = (obj.scaleX ?? 1) * (max / width);
    obj.set({ scaleX: s, scaleY: s });
  }
}

function round(n: number, digits = 0) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

export const MockupCanvas = forwardRef<EditorApi, MockupCanvasProps>(function MockupCanvas(
  { template, initialJson, initialColor, zoomFactor, onReady, onError, onWarning, onSelectionChange, onDropFiles },
  ref
) {
  const stageRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const fabricRef = useRef<Fabric | null>(null);
  const canvasRef = useRef<FabricNamespace.Canvas | null>(null);
  const garmentRef = useRef<FabricNamespace.Image | null>(null);
  const restoringRef = useRef(false);
  /** Incremented per restore; only the latest restore may apply its result. */
  const restoreSeq = useRef(0);
  /** Set when init failed: every mutating action becomes a no-op. */
  const failedRef = useRef(false);
  const readyRef = useRef(false);
  const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [loading, setLoading] = useState(true);
  const [dragActive, setDragActive] = useState(false);
  const [fitZoom, setFitZoom] = useState(0);

  // Keep latest callbacks without re-running the init effect.
  const callbacks = useRef({ onReady, onError, onWarning, onSelectionChange });
  callbacks.current = { onReady, onError, onWarning, onSelectionChange };
  const initial = useRef({ json: initialJson, color: initialColor });

  const area = template.designArea;

  // ---- serialization / history -------------------------------------------

  const serialize = useCallback((): EditorSnapshot | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const json = canvas.toJSON([...SERIALIZE_PROPS]) as DesignJson;
    // Only design layers are persisted; drop canvas-level keys we don't own.
    // Placeholders are swapped back to the original JSON of the layer they stand for.
    const design: DesignJson = { version: json.version, objects: restorePlaceholders(json.objects ?? []) };
    return { json: JSON.stringify(design), garmentColor: useEditor.getState().garmentColor };
  }, []);

  const refreshLayers = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const layers: LayerInfo[] = (canvas.getObjects() as DesignObject[])
      .map((obj) => ({
        id: obj.tfId ?? "",
        name: layerName(obj),
        kind: layerKind(obj),
        visible: obj.visible !== false,
      }))
      .reverse();
    useEditor.getState().setLayers(layers);
  }, []);

  const refreshSelection = useCallback(() => {
    const canvas = canvasRef.current;
    const active = canvas?.getActiveObject() as DesignObject | null | undefined;
    const ids = (canvas?.getActiveObjects() as DesignObject[] | undefined)?.map((o) => o.tfId ?? "") ?? [];
    useEditor.getState().setSelectedIds(ids);
    if (!canvas || !active) {
      callbacks.current.onSelectionChange?.(null);
      return;
    }
    const box = active.getBoundingRect(true, true);
    const isGroup = active.type === "activeSelection";
    const info: SelectionInfo = {
      count: isGroup ? ids.length : 1,
      id: isGroup ? null : active.tfId ?? null,
      kind: isGroup ? null : layerKind(active),
      name: isGroup ? `${ids.length} layers` : layerName(active),
      x: round(box.left - area.x),
      y: round(box.top - area.y),
      angle: round(active.angle ?? 0),
      opacity: round(active.opacity ?? 1, 2),
      width: round(active.getScaledWidth()),
      height: round(active.getScaledHeight()),
      placeholder: !isGroup && isPlaceholder(active),
    };
    if (!isGroup && info.kind === "text") {
      const t = active as FabricNamespace.IText & DesignObject;
      info.text = {
        value: t.text ?? "",
        fontKey: (t.tfFont as FontKey) ?? "geist",
        fontSize: round(t.fontSize ?? 48),
        fill: typeof t.fill === "string" ? t.fill : "#0A0A0F",
        bold: t.fontWeight === "bold" || Number(t.fontWeight) >= 600,
        italic: t.fontStyle === "italic",
        align: (t.textAlign as "left" | "center" | "right") ?? "left",
      };
    }
    callbacks.current.onSelectionChange?.(info);
  }, [area.x, area.y]);

  const commitNow = useCallback(() => {
    if (commitTimer.current) {
      clearTimeout(commitTimer.current);
      commitTimer.current = null;
    }
    if (restoringRef.current || failedRef.current || !readyRef.current) return;
    const snapshot = serialize();
    if (snapshot) useEditor.getState().commit(snapshot);
    refreshLayers();
  }, [serialize, refreshLayers]);

  const commitSoon = useCallback(
    (delay = 0) => {
      if (commitTimer.current) clearTimeout(commitTimer.current);
      commitTimer.current = setTimeout(commitNow, delay);
    },
    [commitNow]
  );

  const restore = useCallback(
    async (snapshot: EditorSnapshot) => {
      const f = fabricRef.current;
      const canvas = canvasRef.current;
      if (!f || !canvas || failedRef.current) return;
      const seq = ++restoreSeq.current;
      if (commitTimer.current) {
        clearTimeout(commitTimer.current);
        commitTimer.current = null;
      }
      restoringRef.current = true;
      try {
        const { objects } = await enlivenDesign(f, JSON.parse(snapshot.json) as DesignJson, area, {
          placeholders: true,
        });
        // A newer undo/redo started meanwhile (or the canvas is gone): drop this result.
        if (seq !== restoreSeq.current || canvasRef.current !== canvas) return;
        canvas.discardActiveObject();
        canvas.remove(...canvas.getObjects());
        objects.forEach((obj) => canvas.add(obj));
        if (garmentRef.current) tintGarment(f, garmentRef.current, snapshot.garmentColor);
        canvas.requestRenderAll();
      } finally {
        if (seq === restoreSeq.current) restoringRef.current = false;
      }
      if (seq !== restoreSeq.current) return;
      refreshLayers();
      refreshSelection();
    },
    [area, refreshLayers, refreshSelection]
  );

  // ---- init ---------------------------------------------------------------

  useEffect(() => {
    let cancelled = false;
    let canvas: FabricNamespace.Canvas | null = null;
    const host = hostRef.current;
    if (!host) return;

    (async () => {
      try {
        const f = await loadFabric();
        if (cancelled) return;
        fabricRef.current = f;

        const el = document.createElement("canvas");
        host.appendChild(el);
        canvas = new f.Canvas(el, {
          width: template.width,
          height: template.height,
          preserveObjectStacking: true,
          controlsAboveOverlay: true,
          selectionColor: "rgba(10, 10, 15, 0.06)",
          selectionBorderColor: "#0A0A0F",
          selectionLineWidth: 1,
          stopContextMenu: true,
          fireRightClick: false,
        });
        canvasRef.current = canvas;

        f.Object.prototype.set({
          borderColor: "#0A0A0F",
          cornerColor: "#FFFFFF",
          cornerStrokeColor: "#0A0A0F",
          cornerStyle: "circle",
          cornerSize: 12,
          transparentCorners: false,
          borderScaleFactor: 1.5,
          padding: 4,
        });

        const garment = await createGarmentImage(f, template, initial.current.color, GARMENT_RESOLUTION);
        if (cancelled) return;
        garmentRef.current = garment;
        canvas.setBackgroundImage(garment, () => undefined);
        installPrintShading(canvas, await createShadingMap(template, GARMENT_RESOLUTION), template);
        if (cancelled) return;

        // Dashed print-area guide, drawn above the design but excluded from JSON/export.
        const guide = new f.Rect({
          left: area.x,
          top: area.y,
          width: area.width,
          height: area.height,
          angle: area.rotation || 0,
          fill: "transparent",
          stroke: GUIDE_STROKE,
          strokeWidth: 1.5,
          strokeDashArray: [10, 8],
          strokeUniform: true,
          selectable: false,
          evented: false,
          excludeFromExport: true,
          objectCaching: false,
        });
        canvas.overlayImage = guide as unknown as FabricNamespace.Image;

        const { objects, failed } = await enlivenDesign(f, initial.current.json, area, { placeholders: true });
        if (cancelled) return;
        if (failed > 0) {
          callbacks.current.onWarning?.(
            failed === 1
              ? "1 layer couldn't be loaded. It's kept unchanged in your design; delete it to remove it."
              : `${failed} layers couldn't be loaded. They're kept unchanged in your design; delete them to remove them.`
          );
        }
        restoringRef.current = true;
        objects.forEach((obj) => {
          const d = obj as DesignObject;
          if (!d.tfId) d.tfId = newLayerId();
          canvas?.add(obj);
        });
        restoringRef.current = false;
        canvas.requestRenderAll();

        // Keep each object's center inside the print area while dragging.
        canvas.on("object:moving", (e) => {
          const target = e.target;
          if (!target) return;
          const c = target.getCenterPoint();
          const x = Math.min(Math.max(c.x, area.x), area.x + area.width);
          const y = Math.min(Math.max(c.y, area.y), area.y + area.height);
          if (x !== c.x || y !== c.y) target.setPositionByOrigin(new f.Point(x, y), "center", "center");
        });
        canvas.on("object:modified", () => {
          commitSoon(0);
          refreshSelection();
        });
        canvas.on("text:changed", (e) => {
          const t = (e as { target?: FabricNamespace.Object }).target;
          if (t) {
            const c = t.getCenterPoint();
            fitTextToArea(t, area);
            t.setPositionByOrigin(c, "center", "center");
            t.setCoords();
            canvas?.requestRenderAll();
          }
          refreshLayers();
          refreshSelection();
          commitSoon(600);
        });
        canvas.on("selection:created", refreshSelection);
        canvas.on("selection:updated", refreshSelection);
        canvas.on("selection:cleared", refreshSelection);
        canvas.on("object:scaling", refreshSelection);
        canvas.on("object:rotating", refreshSelection);
        canvas.on("mouse:up", refreshSelection);

        readyRef.current = true;
        const snapshot = serialize();
        if (snapshot) useEditor.getState().init({ ...snapshot, garmentColor: initial.current.color });
        refreshLayers();
        setLoading(false);
        callbacks.current.onReady?.();
      } catch (err) {
        if (!cancelled) {
          // Never let a half-initialized canvas autosave over the stored design.
          failedRef.current = true;
          setLoading(false);
          callbacks.current.onError?.(err instanceof Error ? err.message : "Could not start the editor");
        }
      }
    })();

    return () => {
      cancelled = true;
      // Normally the parent already flushed (see MockupEditor); commit anything still pending.
      if (commitTimer.current) commitNow();
      readyRef.current = false;
      restoreSeq.current += 1;
      canvas?.dispose();
      canvasRef.current = null;
      garmentRef.current = null;
      host.replaceChildren();
    };
    // Template geometry is fixed for the lifetime of an editor instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template.slug]);

  // ---- responsive zoom ----------------------------------------------------

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const padding = 48;
      const w = Math.max(stage.clientWidth - padding, 100);
      const h = Math.max(stage.clientHeight - padding, 100);
      setFitZoom(Math.min(w / template.width, h / template.height));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [template.width, template.height]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !fitZoom || loading) return;
    const zoom = fitZoom * zoomFactor;
    canvas.setDimensions({
      width: Math.round(template.width * zoom),
      height: Math.round(template.height * zoom),
    });
    canvas.setZoom(zoom);
    canvas.requestRenderAll();
    useEditor.getState().setZoom(zoom);
  }, [fitZoom, zoomFactor, loading, template.width, template.height]);

  // ---- imperative API -----------------------------------------------------

  useImperativeHandle(
    ref,
    (): EditorApi => {
      const withCanvas = <T,>(fn: (f: Fabric, canvas: FabricNamespace.Canvas) => T): T | undefined => {
        const f = fabricRef.current;
        const canvas = canvasRef.current;
        if (!f || !canvas || failedRef.current || !readyRef.current) return undefined;
        return fn(f, canvas);
      };
      const findById = (id: string) =>
        (canvasRef.current?.getObjects() as DesignObject[] | undefined)?.find((o) => o.tfId === id);
      const centerOfArea = () => ({ x: area.x + area.width / 2, y: area.y + area.height / 2 });
      /** The active object, unless it's a placeholder (those are read-only). */
      const editable = (canvas: FabricNamespace.Canvas) => {
        const obj = canvas.getActiveObject();
        return obj && !isPlaceholder(obj) ? obj : null;
      };
      const place = (f: Fabric, canvas: FabricNamespace.Canvas, obj: DesignObject) => {
        obj.tfId = newLayerId();
        applyPrintClip(f, obj, area);
        canvas.add(obj);
        canvas.setActiveObject(obj);
        canvas.requestRenderAll();
        commitNow();
        refreshSelection();
      };

      return {
        addText: () =>
          withCanvas((f, canvas) => {
            const { x, y } = centerOfArea();
            const text = new f.IText("Your text", {
              left: x,
              top: y,
              originX: "center",
              originY: "center",
              fontFamily: resolveFontFamily("geist"),
              fontSize: Math.round(Math.min(area.width, area.height) / 6),
              fontWeight: "bold",
              fill: "#0A0A0F",
              textAlign: "center",
            }) as FabricNamespace.IText & DesignObject;
            text.tfFont = "geist";
            place(f, canvas, text);
          }),

        addImage: (url, name) =>
          new Promise<void>((resolve, reject) => {
            const f = fabricRef.current;
            if (!f || !canvasRef.current || failedRef.current || !readyRef.current) {
              reject(new Error("The editor isn't ready"));
              return;
            }
            // Load the element ourselves: fabric's fromURL never calls back on some errors.
            const el = new Image();
            if (!url.startsWith("data:") && !url.startsWith("blob:")) el.crossOrigin = "anonymous";
            el.onerror = () => reject(new Error("This image could not be loaded"));
            el.onload = () => {
                const canvas = canvasRef.current;
                if (!canvas) return reject(new Error("The editor was closed"));
                if (!el.naturalWidth || !el.naturalHeight) {
                  reject(new Error("This image could not be loaded"));
                  return;
                }
                const img = new f.Image(el);
                const { x, y } = centerOfArea();
                const s = Math.min((area.width * 0.7) / el.naturalWidth, (area.height * 0.7) / el.naturalHeight);
                img.set({ left: x, top: y, originX: "center", originY: "center", scaleX: s, scaleY: s });
                (img as DesignObject).tfName = name.replace(/\.[a-z0-9]+$/i, "") || "Image";
                place(f, canvas, img as DesignObject);
                resolve();
            };
            el.src = url;
          }),

        deleteSelected: () =>
          withCanvas((_f, canvas) => {
            const active = canvas.getActiveObjects();
            if (!active.length) return;
            const obj = canvas.getActiveObject() as FabricNamespace.IText | null;
            if (obj && "isEditing" in obj && obj.isEditing) return;
            canvas.discardActiveObject();
            canvas.remove(...active);
            canvas.requestRenderAll();
            commitNow();
            refreshSelection();
          }),

        duplicateSelected: () =>
          withCanvas((f, canvas) => {
            const active = (canvas.getActiveObjects() as DesignObject[]).filter((o) => !isPlaceholder(o));
            if (!active.length) return;
            const clones: DesignObject[] = [];
            let pending = active.length;
            const done = () => {
              canvas.discardActiveObject();
              if (clones.length === 1) canvas.setActiveObject(clones[0]);
              else if (clones.length > 1) canvas.setActiveObject(new f.ActiveSelection(clones, { canvas }));
              canvas.requestRenderAll();
              commitNow();
              refreshSelection();
            };
            // Clone from absolute positions (objects inside a selection are group-relative).
            canvas.discardActiveObject();
            active.forEach((obj) => {
              obj.clone(
                (copy: DesignObject) => {
                  copy.set({ left: (copy.left ?? 0) + 24, top: (copy.top ?? 0) + 24 });
                  copy.tfId = newLayerId();
                  if (obj.tfFont) copy.tfFont = obj.tfFont;
                  if (obj.tfName) copy.tfName = obj.tfName;
                  applyPrintClip(f, copy, area);
                  canvas.add(copy);
                  clones.push(copy);
                  pending -= 1;
                  if (pending === 0) done();
                },
                [...CUSTOM_PROPS]
              );
            });
          }),

        bringForward: () =>
          withCanvas((_f, canvas) => {
            const obj = canvas.getActiveObject();
            if (!obj) return;
            canvas.bringForward(obj);
            canvas.requestRenderAll();
            commitNow();
          }),

        sendBackward: () =>
          withCanvas((_f, canvas) => {
            const obj = canvas.getActiveObject();
            if (!obj) return;
            canvas.sendBackwards(obj);
            canvas.requestRenderAll();
            commitNow();
          }),

        centerSelected: () =>
          withCanvas((f, canvas) => {
            const obj = editable(canvas);
            if (!obj) return;
            const { x, y } = centerOfArea();
            obj.setPositionByOrigin(new f.Point(x, y), "center", "center");
            obj.setCoords();
            canvas.requestRenderAll();
            commitNow();
            refreshSelection();
          }),

        nudgeSelected: (dx, dy) =>
          withCanvas((f, canvas) => {
            const obj = editable(canvas);
            if (!obj) return;
            const c = obj.getCenterPoint();
            obj.setPositionByOrigin(new f.Point(c.x + dx, c.y + dy), "center", "center");
            obj.setCoords();
            canvas.requestRenderAll();
            commitSoon(400);
            refreshSelection();
          }),

        selectLayer: (id) =>
          withCanvas((_f, canvas) => {
            const obj = findById(id);
            if (!obj || obj.visible === false) return;
            canvas.setActiveObject(obj);
            canvas.requestRenderAll();
            refreshSelection();
          }),

        toggleLayerVisibility: (id) =>
          withCanvas((_f, canvas) => {
            const obj = findById(id);
            if (!obj) return;
            const visible = obj.visible === false;
            obj.set({ visible });
            if (!visible && canvas.getActiveObjects().includes(obj)) canvas.discardActiveObject();
            canvas.requestRenderAll();
            commitNow();
            refreshSelection();
          }),

        moveLayer: (id, direction) =>
          withCanvas((_f, canvas) => {
            const obj = findById(id);
            if (!obj) return;
            if (direction === "up") canvas.bringForward(obj);
            else canvas.sendBackwards(obj);
            canvas.requestRenderAll();
            commitNow();
          }),

        updateSelected: (patch, opts) =>
          withCanvas((f, canvas) => {
            const obj = editable(canvas) as (FabricNamespace.IText & DesignObject) | null;
            if (!obj) return;
            const center = obj.getCenterPoint();
            const before = obj.getBoundingRect(true, true);
            const resized = patch.width !== undefined || patch.height !== undefined;
            // Resizing keeps the top-left corner in place (like X/Y, it's the reference point).
            const targetX = patch.x ?? (resized ? before.left - area.x : undefined);
            const targetY = patch.y ?? (resized ? before.top - area.y : undefined);
            if (patch.opacity !== undefined) obj.set({ opacity: Math.min(1, Math.max(0, patch.opacity)) });
            if (patch.angle !== undefined) obj.rotate(patch.angle);
            // Size in print-area px with the aspect ratio locked.
            if (patch.width !== undefined && patch.width > 0 && obj.width) obj.scale(patch.width / obj.width);
            if (patch.height !== undefined && patch.height > 0 && obj.height) obj.scale(patch.height / obj.height);
            if (patch.text !== undefined) obj.set({ text: patch.text });
            if (patch.fontKey !== undefined) {
              obj.tfFont = patch.fontKey;
              obj.set({ fontFamily: resolveFontFamily(patch.fontKey) });
            }
            if (patch.fontSize !== undefined && patch.fontSize > 0) obj.set({ fontSize: patch.fontSize });
            if (patch.fill !== undefined) obj.set({ fill: patch.fill });
            if (patch.bold !== undefined) obj.set({ fontWeight: patch.bold ? "bold" : "normal" });
            if (patch.italic !== undefined) obj.set({ fontStyle: patch.italic ? "italic" : "normal" });
            if (patch.align !== undefined) obj.set({ textAlign: patch.align });
            // Keep the center fixed while restyling/resizing.
            obj.setPositionByOrigin(center, "center", "center");
            if ("initDimensions" in obj && typeof obj.initDimensions === "function") {
              obj.initDimensions();
              if (patch.text !== undefined || patch.fontKey !== undefined || patch.fontSize !== undefined) {
                fitTextToArea(obj, area);
              }
              obj.setPositionByOrigin(center, "center", "center");
            }
            obj.setCoords();
            // X/Y are the bounding box's top-left relative to the print-area corner.
            if (targetX !== undefined || targetY !== undefined) {
              const box = obj.getBoundingRect(true, true);
              const dx = targetX !== undefined ? area.x + targetX - box.left : 0;
              const dy = targetY !== undefined ? area.y + targetY - box.top : 0;
              obj.setPositionByOrigin(new f.Point(center.x + dx, center.y + dy), "center", "center");
              obj.setCoords();
            }
            canvas.requestRenderAll();
            if (opts?.commit === "now") commitNow();
            else if (opts?.commit !== "none") commitSoon(350);
            refreshLayers();
            refreshSelection();
          }),

        commitNow,

        setGarmentColor: (hex) =>
          withCanvas((f, canvas) => {
            useEditor.getState().setGarmentColor(hex);
            if (garmentRef.current) tintGarment(f, garmentRef.current, hex);
            canvas.requestRenderAll();
            commitNow();
          }),

        undo: () => {
          if (failedRef.current || !readyRef.current) return;
          // Record a pending (debounced) edit first so undo steps back over it, not past it.
          if (commitTimer.current) commitNow();
          const snapshot = useEditor.getState().undo();
          if (snapshot) void restore(snapshot);
        },

        redo: () => {
          if (failedRef.current || !readyRef.current) return;
          if (commitTimer.current) commitNow();
          const snapshot = useEditor.getState().redo();
          if (snapshot) void restore(snapshot);
        },

        getDesignJson: () => {
          const snapshot = serialize();
          return snapshot ? (JSON.parse(snapshot.json) as DesignJson) : { objects: [] };
        },

        hasSelection: () => !!canvasRef.current?.getActiveObject(),

        flush: () => {
          if (failedRef.current || !readyRef.current) return null;
          commitNow();
          return useEditor.getState().present;
        },
      };
    },
    [area, commitNow, commitSoon, refreshLayers, refreshSelection, restore, serialize]
  );

  // ---- drag & drop --------------------------------------------------------

  const onDragOver = (e: React.DragEvent) => {
    if (!onDropFiles || failedRef.current || !e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    setDragActive(true);
  };
  const onDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragActive(false);
  };
  const onDrop = (e: React.DragEvent) => {
    if (!onDropFiles) return;
    e.preventDefault();
    if (failedRef.current) return;
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files).filter(isAcceptedImage);
    if (files.length) onDropFiles(files);
  };

  return (
    <div
      ref={stageRef}
      className="relative flex h-full w-full overflow-auto"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div className="m-auto p-6">
        <div
          ref={hostRef}
          className={cn(
            "overflow-hidden rounded-xl border bg-card shadow-sm transition-opacity",
            loading && "opacity-0"
          )}
          aria-label={`${template.name} canvas`}
          role="img"
        />
      </div>

      {loading && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading garment…
        </div>
      )}

      {dragActive && (
        <div className="pointer-events-none absolute inset-3 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary bg-background/80 text-sm font-medium">
          <Upload className="h-8 w-8" />
          Drop to add to the print area
        </div>
      )}
    </div>
  );
});
