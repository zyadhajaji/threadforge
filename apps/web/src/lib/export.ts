/**
 * Client-only mockup rendering.
 *
 * Everything here runs in the browser (Fabric.js 5 needs a DOM). Functions take
 * plain editor state — template, garment color, serialized design layers — and
 * return Blobs / data URLs, so the same pipeline drives previews, single
 * exports and the "all colorways" zip.
 */
import type { fabric as FabricNamespace } from "fabric";
import type { DesignArea } from "@/lib/templates";

export type Fabric = typeof FabricNamespace;

/** Custom properties persisted on every design object. */
export const CUSTOM_PROPS = ["tfId", "tfName", "tfFont"] as const;

export type ExportFormat = "png" | "webp";
export type ExportBackground = "transparent" | "white" | "studio";

export const EXPORT_BACKGROUNDS: Record<ExportBackground, { label: string; color: string | null }> = {
  transparent: { label: "Transparent", color: null },
  white: { label: "White", color: "#FFFFFF" },
  studio: { label: "Studio grey", color: "#F4F4F5" },
};

/** The subset of a garment template the renderer needs. */
export type RenderTemplate = {
  imageUrl: string;
  width: number;
  height: number;
  designArea: DesignArea;
};

/** Serialized design layers as stored in `Mockup.canvasJson`. */
export type DesignJson = { version?: string; objects?: unknown[] } & Record<string, unknown>;

// ---------------------------------------------------------------------------
// Fabric loader
// ---------------------------------------------------------------------------

let fabricPromise: Promise<Fabric> | null = null;

/** Lazily import Fabric on the client only (keeps SSR / `next build` happy). */
export function loadFabric(): Promise<Fabric> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Fabric can only be loaded in the browser"));
  }
  if (!fabricPromise) {
    fabricPromise = import("fabric").then((mod) => {
      const ns = (mod as unknown as { fabric?: Fabric; default?: { fabric?: Fabric } });
      const f = ns.fabric ?? ns.default?.fabric;
      if (!f) throw new Error("Failed to load Fabric.js");
      // Canvas2D filters: no WebGL texture-size limits, identical output everywhere.
      f.filterBackend = new f.Canvas2dFilterBackend();
      return f;
    });
  }
  return fabricPromise;
}

// ---------------------------------------------------------------------------
// Garment base image
// ---------------------------------------------------------------------------

const garmentCache = new Map<string, Promise<HTMLCanvasElement>>();

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith("data:") && !src.startsWith("/")) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image: ${src}`));
    img.src = src;
  });
}

/**
 * Rasterize the garment (usually an SVG) at `resolution` × its logical size.
 * Drawing into a canvas with explicit dimensions avoids intrinsic-size quirks
 * of SVGs inside <img> and gives filters a predictable pixel buffer.
 */
export function rasterizeGarment(template: RenderTemplate, resolution: number): Promise<HTMLCanvasElement> {
  const key = `${template.imageUrl}@${resolution}`;
  let cached = garmentCache.get(key);
  if (!cached) {
    cached = loadHtmlImage(template.imageUrl).then((img) => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(template.width * resolution);
      canvas.height = Math.round(template.height * resolution);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D context unavailable");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas;
    });
    cached.catch(() => garmentCache.delete(key));
    garmentCache.set(key, cached);
  }
  return cached;
}

/**
 * Build the Fabric image for the garment, tinted with a multiply BlendColor
 * filter: white areas take the garment color, grey shading/folds stay.
 * The returned image is sized to the template's logical coordinates.
 */
export async function createGarmentImage(
  f: Fabric,
  template: RenderTemplate,
  color: string,
  resolution: number
): Promise<FabricNamespace.Image> {
  const source = await rasterizeGarment(template, resolution);
  const image = new f.Image(source, {
    left: 0,
    top: 0,
    originX: "left",
    originY: "top",
    scaleX: template.width / source.width,
    scaleY: template.height / source.height,
    selectable: false,
    evented: false,
    excludeFromExport: true,
    objectCaching: false,
  });
  tintGarment(f, image, color);
  return image;
}

/** Re-apply the garment color to an image created by `createGarmentImage`. */
export function tintGarment(f: Fabric, image: FabricNamespace.Image, color: string) {
  const isWhite = color.toUpperCase() === "#FFFFFF";
  image.filters = isWhite
    ? []
    : [new f.Image.filters.BlendColor({ color, mode: "multiply", alpha: 1 })];
  image.applyFilters();
}

// ---------------------------------------------------------------------------
// Design layers
// ---------------------------------------------------------------------------

/** A rect equal to the print area, used as an absolute clip for each layer. */
export function createPrintClip(f: Fabric, area: DesignArea) {
  return new f.Rect({
    left: area.x,
    top: area.y,
    width: area.width,
    height: area.height,
    angle: area.rotation || 0,
    originX: "left",
    originY: "top",
    absolutePositioned: true,
    fill: "#000",
    strokeWidth: 0,
  });
}

/** Clip a design object to the print area so nothing renders outside it. */
export function applyPrintClip(f: Fabric, obj: FabricNamespace.Object, area: DesignArea) {
  obj.clipPath = createPrintClip(f, area);
  obj.objectCaching = false;
}

/** Font keys stored in `tfFont`, resolved to a CSS font-family at runtime. */
export const FONT_OPTIONS = [
  { key: "geist", label: "Geist", fallback: "Geist, ui-sans-serif, system-ui, sans-serif", cssVar: "--font-geist-sans" },
  { key: "geist-mono", label: "Geist Mono", fallback: "'Geist Mono', ui-monospace, monospace", cssVar: "--font-geist-mono" },
  { key: "helvetica", label: "Helvetica", fallback: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { key: "impact", label: "Impact", fallback: "Impact, 'Arial Black', 'Helvetica Neue', sans-serif" },
  { key: "georgia", label: "Georgia", fallback: "Georgia, 'Times New Roman', serif" },
  { key: "courier", label: "Courier", fallback: "'Courier New', Courier, monospace" },
] as const;

export type FontKey = (typeof FONT_OPTIONS)[number]["key"];

export function resolveFontFamily(key: string | undefined): string {
  const option = FONT_OPTIONS.find((o) => o.key === key) ?? FONT_OPTIONS[0];
  if ("cssVar" in option && typeof document !== "undefined") {
    const value = getComputedStyle(document.documentElement).getPropertyValue(option.cssVar).trim();
    if (value) return value;
  }
  return option.fallback;
}

type DesignObject = FabricNamespace.Object & {
  tfId?: string;
  tfName?: string;
  tfFont?: string;
  /** Set on placeholders: the original JSON of a layer that failed to load. */
  tfRaw?: Record<string, unknown>;
};

/** Extra props that must survive `toJSON` so placeholders can be swapped back. */
export const SERIALIZE_PROPS = [...CUSTOM_PROPS, "tfRaw"] as const;

const PLACEHOLDER_STROKE = "#A1A1AA";

function num(v: unknown, fallback: number) {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

/**
 * Stand-in for a layer that couldn't be loaded (e.g. an image whose src is
 * gone). It keeps the original JSON in `tfRaw` so saving never drops data,
 * shows where the layer was, and can only be deleted deliberately.
 */
function createPlaceholder(f: Fabric, raw: Record<string, unknown>): DesignObject {
  const rect = new f.Rect({
    left: num(raw.left, 0),
    top: num(raw.top, 0),
    width: Math.max(1, num(raw.width, 100)),
    height: Math.max(1, num(raw.height, 100)),
    scaleX: num(raw.scaleX, 1),
    scaleY: num(raw.scaleY, 1),
    angle: num(raw.angle, 0),
    originX: (raw.originX as string) ?? "left",
    originY: (raw.originY as string) ?? "top",
    fill: "rgba(113, 113, 122, 0.10)",
    stroke: PLACEHOLDER_STROKE,
    strokeWidth: 1.5,
    strokeDashArray: [6, 6],
    strokeUniform: true,
    visible: raw.visible !== false,
    lockMovementX: true,
    lockMovementY: true,
    lockScalingX: true,
    lockScalingY: true,
    lockRotation: true,
    hasControls: false,
  }) as DesignObject;
  rect.tfId = typeof raw.tfId === "string" ? raw.tfId : undefined;
  rect.tfName = `${typeof raw.tfName === "string" && raw.tfName ? raw.tfName : "Layer"} (couldn't load)`;
  rect.tfRaw = raw;
  return rect;
}

export function isPlaceholder(obj: FabricNamespace.Object) {
  return !!(obj as DesignObject).tfRaw;
}

/** Swap placeholders back to their original JSON after `canvas.toJSON(SERIALIZE_PROPS)`. */
export function restorePlaceholders(objects: unknown[]): unknown[] {
  return objects.map((o) =>
    o && typeof o === "object" && "tfRaw" in o && (o as { tfRaw?: unknown }).tfRaw
      ? (o as { tfRaw: unknown }).tfRaw
      : o
  );
}

function enlivenOne(f: Fabric, raw: unknown): Promise<DesignObject | null> {
  return new Promise((resolve) => {
    try {
      f.util.enlivenObjects([raw], (out: DesignObject[]) => resolve(out[0] ?? null), "");
    } catch {
      resolve(null);
    }
  });
}

export type EnlivenResult = { objects: DesignObject[]; failed: number };

/**
 * Turn serialized design JSON into Fabric objects, re-resolving fonts and
 * re-applying the print-area clip (so restores are correct even if the
 * template's design area changed).
 *
 * Fabric silently drops objects that fail to load; we enliven one by one so
 * failures are detected. With `placeholders` (the editor), failed layers are
 * kept as placeholders carrying their raw JSON; otherwise (exports) skipped.
 */
export async function enlivenDesign(
  f: Fabric,
  json: DesignJson | null | undefined,
  area: DesignArea,
  opts: { placeholders?: boolean } = {}
): Promise<EnlivenResult> {
  const raws = Array.isArray(json?.objects) ? json.objects : [];
  const loaded = await Promise.all(raws.map((raw) => enlivenOne(f, raw)));
  const objects: DesignObject[] = [];
  let failed = 0;
  loaded.forEach((obj, i) => {
    const raw = raws[i];
    if (!obj) {
      failed += 1;
      if (opts.placeholders && raw && typeof raw === "object") {
        const ph = createPlaceholder(f, raw as Record<string, unknown>);
        applyPrintClip(f, ph, area);
        objects.push(ph);
      }
      return;
    }
    if (obj.tfFont && "fontFamily" in obj) {
      (obj as FabricNamespace.IText).set("fontFamily", resolveFontFamily(obj.tfFont));
    }
    applyPrintClip(f, obj, area);
    objects.push(obj);
  });
  return { objects, failed };
}

// ---------------------------------------------------------------------------
// Print shading ("ink sits in the fabric")
// ---------------------------------------------------------------------------

/** Opacity of the garment's own shading multiplied over the design. */
export const PRINT_SHADING_STRENGTH = 0.6;
/**
 * The garment art's folds are drawn very softly (5–15% darkening), which reads
 * on bare fabric but disappears on ink; amplify the deviation from white.
 */
export const PRINT_SHADING_CONTRAST = 4;

const shadingCache = new Map<string, Promise<HTMLCanvasElement>>();

/**
 * Grayscale luminance map of the untinted garment, normalized so the
 * brightest fabric in the print area is pure white: flat fabric leaves the
 * design untouched, folds/seams/grain darken it.
 */
export function createShadingMap(template: RenderTemplate, resolution: number): Promise<HTMLCanvasElement> {
  const key = `${template.imageUrl}@${resolution}`;
  let cached = shadingCache.get(key);
  if (!cached) {
    cached = rasterizeGarment(template, resolution).then((src) => {
      const out = document.createElement("canvas");
      out.width = src.width;
      out.height = src.height;
      const ctx = out.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas 2D context unavailable");
      ctx.drawImage(src, 0, 0);
      const img = ctx.getImageData(0, 0, out.width, out.height);
      const d = img.data;
      const lum = (i: number) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      // Brightest opaque pixel inside the print area.
      const a = template.designArea;
      const x0 = Math.max(0, Math.floor(a.x * resolution));
      const y0 = Math.max(0, Math.floor(a.y * resolution));
      const x1 = Math.min(out.width, Math.ceil((a.x + a.width) * resolution));
      const y1 = Math.min(out.height, Math.ceil((a.y + a.height) * resolution));
      let max = 1;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * out.width + x) * 4;
          if (d[i + 3] > 200) max = Math.max(max, lum(i));
        }
      }
      const k = 255 / max;
      for (let i = 0; i < d.length; i += 4) {
        // Transparent pixels become white (a no-op under multiply).
        const alpha = d[i + 3] / 255;
        const normalized = Math.min(255, lum(i) * k);
        const shaded = Math.max(0, 255 - (255 - normalized) * PRINT_SHADING_CONTRAST);
        const v = shaded * alpha + 255 * (1 - alpha);
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return out;
    });
    cached.catch(() => shadingCache.delete(key));
    shadingCache.set(key, cached);
  }
  return cached;
}

type RenderObjects = (ctx: CanvasRenderingContext2D, objects: FabricNamespace.Object[]) => void;

/**
 * Make `canvas` render its design layers through the garment's shading:
 * layers are drawn into an offscreen buffer, the shading map (masked to the
 * layers' own alpha) is multiplied over them, and the result is composited
 * onto the canvas. Bare fabric is never touched, so there's no visible box.
 * Nothing is added to the object stack, so it never appears in canvasJson.
 */
export function installPrintShading(
  canvas: FabricNamespace.StaticCanvas,
  map: HTMLCanvasElement,
  template: RenderTemplate,
  strength = PRINT_SHADING_STRENGTH
) {
  const target = canvas as unknown as { _renderObjects: RenderObjects };
  const original = target._renderObjects.bind(canvas);
  const layer = document.createElement("canvas");
  const mask = document.createElement("canvas");

  target._renderObjects = (ctx, objects) => {
    const lctx = layer.getContext("2d");
    const mctx = mask.getContext("2d");
    if (!objects.length || strength <= 0 || !lctx || !mctx) return original(ctx, objects);
    const { width, height } = ctx.canvas;
    for (const c of [layer, mask]) {
      if (c.width !== width) c.width = width;
      if (c.height !== height) c.height = height;
    }
    const m = ctx.getTransform();

    // 1. Design layers alone.
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = "source-over";
    lctx.globalAlpha = 1;
    lctx.clearRect(0, 0, width, height);
    lctx.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
    lctx.setTransform(m);
    original(lctx, objects);

    // 2. Shading map, cut to the design's alpha.
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.globalCompositeOperation = "source-over";
    mctx.clearRect(0, 0, width, height);
    mctx.setTransform(m);
    mctx.drawImage(map, 0, 0, template.width, template.height);
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.globalCompositeOperation = "destination-in";
    mctx.drawImage(layer, 0, 0);

    // 3. Multiply it into the design.
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = "multiply";
    lctx.globalAlpha = strength;
    lctx.drawImage(mask, 0, 0);
    lctx.globalCompositeOperation = "source-over";
    lctx.globalAlpha = 1;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  };
}

async function fontsReady() {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore — fall back to whatever is available
    }
  }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

export type RenderOptions = {
  template: RenderTemplate;
  garmentColor: string;
  design: DesignJson | null;
  /** Output size multiplier over the 1000×1200 logical space. */
  scale: number;
  format?: ExportFormat;
  background?: ExportBackground;
  /** 0–1, WebP only. */
  quality?: number;
};

type Renderer = {
  render: (garmentColor: string) => Promise<Blob>;
  dispose: () => void;
};

function canvasToBlob(el: HTMLCanvasElement, format: ExportFormat, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    el.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not encode image"))),
      format === "webp" ? "image/webp" : "image/png",
      quality
    );
  });
}

/**
 * Prepare an offscreen canvas with the design loaded once; `render(color)`
 * swaps only the garment tint, so rendering many colorways is cheap.
 */
async function createRenderer(opts: Omit<RenderOptions, "garmentColor">): Promise<Renderer> {
  const f = await loadFabric();
  const { template, scale } = opts;
  const format = opts.format ?? "png";
  const quality = opts.quality ?? 0.92;
  const bg = EXPORT_BACKGROUNDS[opts.background ?? "transparent"].color;

  await fontsReady();

  const canvas = new f.StaticCanvas(null, {
    width: Math.round(template.width * scale),
    height: Math.round(template.height * scale),
    enableRetinaScaling: false,
    renderOnAddRemove: false,
  });
  canvas.setZoom(scale);
  if (bg) canvas.backgroundColor = bg;

  // Garment pixels at (at least) output resolution so it stays crisp.
  const resolution = Math.max(0.25, scale);
  const garment = await createGarmentImage(f, template, "#FFFFFF", resolution);
  canvas.setBackgroundImage(garment, () => undefined);

  installPrintShading(canvas, await createShadingMap(template, resolution), template);

  const { objects } = await enlivenDesign(f, opts.design, template.designArea);
  objects.forEach((obj) => canvas.add(obj));

  return {
    async render(garmentColor) {
      tintGarment(f, garment, garmentColor);
      canvas.renderAll();
      return canvasToBlob(canvas.getElement(), format, quality);
    },
    dispose() {
      canvas.dispose();
    },
  };
}

/** Render one mockup (garment + design) to an image Blob. */
export async function renderMockup(opts: RenderOptions): Promise<Blob> {
  const renderer = await createRenderer(opts);
  try {
    return await renderer.render(opts.garmentColor);
  } finally {
    renderer.dispose();
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read blob"));
    reader.readAsDataURL(blob);
  });
}

/** Small preview for mockup cards (defaults to 0.25× WebP on a studio background). */
export async function renderPreviewDataUrl(
  opts: Omit<RenderOptions, "scale" | "format"> & { scale?: number }
): Promise<string> {
  const blob = await renderMockup({
    background: "studio",
    quality: 0.8,
    ...opts,
    scale: opts.scale ?? 0.25,
    format: "webp",
  });
  return blobToDataUrl(blob);
}

export type Colorway = { name: string; hex: string };

/**
 * Render the same design on every colorway and bundle the images in a zip.
 * Requires the `jszip` package.
 */
export async function renderColorwaysZip(
  opts: Omit<RenderOptions, "garmentColor"> & {
    colors: Colorway[];
    baseName: string;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const renderer = await createRenderer(opts);
  const ext = (opts.format ?? "png") === "webp" ? "webp" : "png";
  try {
    for (let i = 0; i < opts.colors.length; i++) {
      const color = opts.colors[i];
      const blob = await renderer.render(color.hex);
      zip.file(`${opts.baseName}-${slugPart(color.name)}.${ext}`, blob);
      opts.onProgress?.(i + 1, opts.colors.length);
    }
  } finally {
    renderer.dispose();
  }
  // Images are already compressed; store them as-is.
  return zip.generateAsync({ type: "blob", compression: "STORE" });
}

function slugPart(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "color"
  );
}

export function exportFileName(name: string, suffix: string, ext: string) {
  return `${slugPart(name) || "mockup"}${suffix ? `-${slugPart(suffix)}` : ""}.${ext}`;
}

/** Trigger a browser download for a Blob. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
