"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEditor, type EditorSnapshot } from "@/hooks/useEditor";
import {
  downloadBlob,
  exportFileName,
  renderColorwaysZip,
  renderMockup,
  renderPreviewDataUrl,
  type DesignJson,
} from "@/lib/export";
import type { GarmentTemplate } from "@/lib/templates";
import { MockupCanvas, type EditorApi, type SelectionInfo } from "./canvas";
import { ExportDialog, type ExportRequest } from "./export-dialog";
import { GarmentColors, type GarmentColor } from "./garment-colors";
import { LayersPanel } from "./layers-panel";
import { PropertiesPanel } from "./properties-panel";
import { EditorToolbar } from "./toolbar";
import { isAcceptedImage, isTypingTarget } from "./utils";

const AUTOSAVE_DELAY = 800;

/** Bumped whenever an editor mounts; late background writes from a closed editor check it. */
let editorSessionToken = 0;
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

export type EditorSavePayload = {
  canvasJson: DesignJson;
  garmentColor: string;
  /** Small rendered preview; undefined when it could not be generated this time. */
  previewDataUrl?: string;
};

/** Optional feedback from the store, e.g. "saved, but the preview was skipped". */
export type EditorSaveResult = { warning?: string };

export type EditorMockup = {
  id: string;
  name: string;
  garmentColor: string;
  canvasJson: DesignJson | null;
};

interface MockupEditorProps {
  mockup: EditorMockup;
  template: GarmentTemplate;
  colors: GarmentColor[];
  backHref: string;
  /** Persist the design. Side effects (storage / network) live with the caller. */
  onSave: (payload: EditorSavePayload) => Promise<EditorSaveResult | void>;
  /** Turn an uploaded file into a URL the canvas can load (data URL, CDN URL…). */
  onUploadImage: (file: File) => Promise<string>;
}

export function MockupEditor({ mockup, template, colors, backHref, onSave, onUploadImage }: MockupEditorProps) {
  const apiRef = useRef<EditorApi>(null);
  const [ready, setReady] = useState(false);
  const [selection, setSelection] = useState<SelectionInfo | null>(null);
  const [zoomFactor, setZoomFactor] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** The canvas failed to start: read-only, nothing may be saved over the stored design. */
  const [failed, setFailed] = useState(false);
  const garmentColor = useEditor((s) => s.garmentColor);

  const api = () => apiRef.current;

  // Fresh store per editor instance.
  useEffect(() => {
    useEditor.getState().reset();
    useEditor.getState().setOwner(mockup.id);
    useEditor.getState().setGarmentColor(mockup.garmentColor);
    return () => useEditor.getState().reset();
  }, [mockup.id, mockup.garmentColor]);

  // ---- autosave -----------------------------------------------------------

  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  const saving = useRef(false);
  const pending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(false);
  /** The last snapshot known to be persisted (initial load counts). */
  const savedSnapshot = useRef<EditorSnapshot | null>(null);

  /** Store state is only ours while mounted and owned by this mockup. */
  const ownsStore = useCallback(() => mounted.current && useEditor.getState().ownerId === mockup.id, [mockup.id]);

  const save = useCallback(
    async (withPreview = true) => {
      if (!ownsStore()) return;
      const present = useEditor.getState().present;
      if (!present) return;
      if (saving.current) {
        pending.current = true;
        return;
      }
      saving.current = true;
      useEditor.getState().setSaveStatus("saving");
      try {
        const canvasJson = JSON.parse(present.json) as DesignJson;
        let previewDataUrl: string | undefined;
        if (withPreview) {
          try {
            previewDataUrl = await renderPreviewDataUrl({
              template,
              garmentColor: present.garmentColor,
              design: canvasJson,
            });
          } catch {
            previewDataUrl = undefined;
          }
        }
        // Unmounted while rendering: the unmount flush already wrote the latest state.
        if (!ownsStore()) return;
        const result = await saveRef.current({ canvasJson, garmentColor: present.garmentColor, previewDataUrl });
        savedSnapshot.current = present;
        if (!ownsStore()) return;
        if (result?.warning) setNotice(result.warning);
        const latest = useEditor.getState().present;
        useEditor.getState().setSaveStatus(latest === present ? "saved" : "unsaved");
      } catch (err) {
        if (!ownsStore()) return;
        useEditor.getState().setSaveStatus("error");
        setNotice(err instanceof Error ? `Couldn't save: ${err.message}` : "Couldn't save your changes");
      } finally {
        saving.current = false;
        if (pending.current) {
          pending.current = false;
          if (ownsStore()) void save(withPreview);
        }
      }
    },
    [template, ownsStore]
  );

  useEffect(() => {
    return useEditor.subscribe((state, prev) => {
      if (state.revision === 0 && state.present && state.present !== prev.present) {
        savedSnapshot.current = state.present; // freshly loaded design
        return;
      }
      if (state.revision === prev.revision || state.revision === 0) return;
      useEditor.getState().setSaveStatus("unsaved");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void save(), AUTOSAVE_DELAY);
    });
  }, [save]);

  // Warn before closing the tab with unsaved (or failed) changes.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const status = useEditor.getState().saveStatus;
      if (status === "unsaved" || status === "saving" || status === "error") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  /*
   * Flush on unmount (in-app navigation). A layout-effect cleanup runs during
   * the commit's mutation phase — before any passive cleanup (store reset,
   * canvas dispose) — so the canvas is still alive and the store still ours.
   * The final write uses the captured snapshot directly and runs synchronously
   * for local storage; a preview refresh follows in the background.
   */
  useLayoutEffect(() => {
    mounted.current = true;
    const editor = apiRef.current;
    const saveFn = saveRef;
    return () => {
      const snapshot = editor?.flush() ?? null;
      const owned = useEditor.getState().ownerId === mockup.id;
      mounted.current = false;
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      if (!snapshot || !owned || snapshot === savedSnapshot.current) return;
      const canvasJson = JSON.parse(snapshot.json) as DesignJson;
      const write = saveFn.current;
      void Promise.resolve(write({ canvasJson, garmentColor: snapshot.garmentColor })).then(
        async () => {
          savedSnapshot.current = snapshot;
          const token = ++editorSessionToken;
          const previewDataUrl = await renderPreviewDataUrl({
            template,
            garmentColor: snapshot.garmentColor,
            design: canvasJson,
          }).catch(() => undefined);
          // Only if no editor opened since: never overwrite a newer session's state.
          if (previewDataUrl && token === editorSessionToken) {
            await write({ canvasJson, garmentColor: snapshot.garmentColor, previewDataUrl });
          }
        },
        () => undefined
      );
    };
  }, [mockup.id, template]);

  useEffect(() => {
    editorSessionToken += 1;
  }, []);

  // ---- uploads ------------------------------------------------------------

  const addFiles = useCallback(
    async (files: File[]) => {
      const accepted = files.filter(isAcceptedImage);
      if (accepted.length < files.length) setNotice("Only PNG, JPG and SVG files can be added.");
      if (!accepted.length) return;
      setUploading(true);
      try {
        for (const file of accepted) {
          const url = await onUploadImage(file);
          await apiRef.current?.addImage(url, file.name);
        }
      } catch (err) {
        setNotice(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setUploading(false);
      }
    },
    [onUploadImage]
  );

  // ---- keyboard shortcuts -------------------------------------------------

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!ready || isTypingTarget(e.target)) return;
      // Ignore while a dialog/menu has focus.
      if (e.target instanceof HTMLElement && e.target.closest("[role=dialog],[role=menu],[role=listbox]")) return;
      const editor = apiRef.current;
      if (!editor) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) editor.redo();
        else editor.undo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        editor.redo();
        return;
      }
      if (mod && key === "d") {
        if (!editor.hasSelection()) return;
        e.preventDefault();
        editor.duplicateSelected();
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && editor.hasSelection()) {
        e.preventDefault();
        editor.deleteSelected();
        return;
      }
      const arrows: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      if (arrows[e.key] && editor.hasSelection() && !mod) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        editor.nudgeSelected(arrows[e.key][0] * step, arrows[e.key][1] * step);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ready]);

  // ---- export -------------------------------------------------------------

  const exportSingle = async (req: ExportRequest) => {
    const design = api()?.getDesignJson() ?? null;
    const blob = await renderMockup({ template, garmentColor, design, ...req });
    const colorName = colors.find((c) => c.hex.toUpperCase() === garmentColor.toUpperCase())?.name ?? garmentColor;
    downloadBlob(blob, exportFileName(mockup.name, `${colorName}-${req.scale}x`, req.format));
  };

  const exportColorways = async (
    req: ExportRequest & { colors: GarmentColor[] },
    onProgress: (done: number, total: number) => void
  ) => {
    const design = api()?.getDesignJson() ?? null;
    const zip = await renderColorwaysZip({
      template,
      design,
      format: req.format,
      scale: req.scale,
      background: req.background,
      colors: req.colors,
      baseName: exportFileName(mockup.name, "", "x").replace(/\.x$/, ""),
      onProgress,
    });
    downloadBlob(zip, exportFileName(mockup.name, `colorways-${req.scale}x`, "zip"));
  };

  const zoomBy = (dir: 1 | -1) =>
    setZoomFactor((z) => {
      const idx = ZOOM_STEPS.findIndex((s) => s >= z - 0.001);
      const next = ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, (idx === -1 ? 2 : idx) + dir))];
      return next;
    });

  const hasSelection = !!selection;

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-full flex-col overflow-hidden bg-background">
        <EditorToolbar
          name={mockup.name}
          templateName={template.name}
          backHref={backHref}
          hasSelection={hasSelection}
          onUndo={() => api()?.undo()}
          onRedo={() => api()?.redo()}
          onBringForward={() => api()?.bringForward()}
          onSendBackward={() => api()?.sendBackward()}
          onCenter={() => api()?.centerSelected()}
          onDuplicate={() => api()?.duplicateSelected()}
          onDelete={() => api()?.deleteSelected()}
          onZoomIn={() => zoomBy(1)}
          onZoomOut={() => zoomBy(-1)}
          onZoomFit={() => setZoomFactor(1)}
          onExport={() => setExportOpen(true)}
        />

        {notice && (
          <div className="flex items-center gap-2 border-b bg-muted px-4 py-2 text-sm" role="alert">
            <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
            <span className="flex-1">{notice}</span>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setNotice(null)} aria-label="Dismiss">
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}

        <div className="flex min-h-0 flex-1">
          <aside className="hidden w-60 shrink-0 border-r bg-card md:block" aria-label="Layers">
            <LayersPanel
              uploading={uploading}
              disabled={failed || !ready}
              onAddText={() => api()?.addText()}
              onAddFiles={addFiles}
              onSelect={(id) => api()?.selectLayer(id)}
              onToggleVisibility={(id) => api()?.toggleLayerVisibility(id)}
              onMove={(id, dir) => api()?.moveLayer(id, dir)}
            />
          </aside>

          <div className="min-w-0 flex-1 bg-muted/50">
            <MockupCanvas
              ref={apiRef}
              template={template}
              initialJson={mockup.canvasJson}
              initialColor={mockup.garmentColor}
              zoomFactor={zoomFactor}
              onReady={() => setReady(true)}
              onError={(message) => {
                setFailed(true);
                setNotice(`The editor couldn't start (${message}). Your saved design was left untouched.`);
              }}
              onWarning={setNotice}
              onSelectionChange={setSelection}
              onDropFiles={failed ? undefined : addFiles}
            />
          </div>

          <aside className="w-72 shrink-0 space-y-6 overflow-y-auto border-l bg-card p-4" aria-label="Properties">
            <GarmentColors colors={colors} value={garmentColor} onChange={(hex) => api()?.setGarmentColor(hex)} />
            <Separator />
            <section className="space-y-3" aria-labelledby="properties-heading">
              <h2 id="properties-heading" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Properties
              </h2>
              <PropertiesPanel
                selection={selection}
                onUpdate={(patch, opts) => api()?.updateSelected(patch, opts)}
                onCenter={() => api()?.centerSelected()}
                onDuplicate={() => api()?.duplicateSelected()}
                onDelete={() => api()?.deleteSelected()}
              />
            </section>
          </aside>
        </div>

        <ExportDialog
          open={exportOpen}
          onOpenChange={setExportOpen}
          logicalWidth={template.width}
          logicalHeight={template.height}
          colors={colors}
          currentColor={garmentColor}
          onExportSingle={exportSingle}
          onExportColorways={exportColorways}
        />
      </div>
    </TooltipProvider>
  );
}
