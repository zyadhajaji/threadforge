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

type DesignObject = FabricNamespace.Object & { tfId?: string; tfName?: string; tfFont?: string };

/**
 * Turn serialized design JSON into Fabric objects, re-resolving fonts and
 * re-applying the print-area clip (so restores are correct even if the
 * template's design area changed).
 */
export function enlivenDesign(f: Fabric, json: DesignJson | null | undefined, area: DesignArea): Promise<DesignObject[]> {
  const objects = Array.isArray(json?.objects) ? json.objects : [];
  if (!objects.length) return Promise.resolve([]);
  return new Promise((resolve) => {
    f.util.enlivenObjects(
      objects,
      (enlivened: DesignObject[]) => {
        for (const obj of enlivened) {
          if (obj.tfFont && "fontFamily" in obj) {
            (obj as FabricNamespace.IText).set("fontFamily", resolveFontFamily(obj.tfFont));
          }
          applyPrintClip(f, obj, area);
        }
        resolve(enlivened);
      },
      ""
    );
  });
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

  const objects = await enlivenDesign(f, opts.design, template.designArea);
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
