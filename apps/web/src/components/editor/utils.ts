export const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/svg+xml"];
export const ACCEPT_ATTR = ".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml";

export function isAcceptedImage(file: File) {
  return ACCEPTED_IMAGE_TYPES.includes(file.type) || /\.(png|jpe?g|svg)$/i.test(file.name);
}

export function newLayerId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `l_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** True when a keyboard event comes from a field where shortcuts must not fire. */
export function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("This file could not be read as an image"));
    img.src = src;
  });
}

function svgSize(svgText: string): { width: number; height: number } | null {
  const viewBox = svgText.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (viewBox) return { width: parseFloat(viewBox[1]), height: parseFloat(viewBox[2]) };
  const w = svgText.match(/<svg[^>]*\swidth\s*=\s*["']([\d.]+)/i);
  const h = svgText.match(/<svg[^>]*\sheight\s*=\s*["']([\d.]+)/i);
  if (w && h) return { width: parseFloat(w[1]), height: parseFloat(h[1]) };
  return null;
}

/** Approximate decoded size of a base64 data URL. */
export function dataUrlBytes(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  return Math.floor(((dataUrl.length - comma - 1) * 3) / 4);
}

function hasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const { data } = ctx.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
}

/** Default upload budget: keeps demo mockups well inside the ~5 MB localStorage quota. */
export const UPLOAD_BYTE_BUDGET = 500 * 1024;

/**
 * Normalize an uploaded design file into a data URL suitable for the canvas:
 * - SVGs are rasterized (consistent sizing across browsers),
 * - everything is re-encoded to fit `budget` bytes: PNG only when the image has
 *   transparency and stays small, otherwise WebP (keeps alpha) or JPEG (opaque),
 *   lowering quality and then size until it fits.
 */
export async function prepareImageFile(file: File, maxSide = 1600, budget = UPLOAD_BYTE_BUDGET): Promise<string> {
  const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
  const dataUrl = await readAsDataUrl(file);
  const img = await loadImage(dataUrl);

  let width = img.naturalWidth;
  let height = img.naturalHeight;
  if (isSvg) {
    const size = svgSize(await file.text());
    if (size && size.width > 0 && size.height > 0) {
      width = size.width;
      height = size.height;
    }
    if (!width || !height) {
      width = 1000;
      height = 1000;
    }
  } else if (Math.max(width, height) <= maxSide && file.size <= budget) {
    return dataUrl; // already small: keep the original bytes
  }

  // SVGs are vector: render them at the max size. Rasters are only ever downscaled.
  let ratio = isSvg ? maxSide / Math.max(width, height) : Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is not available in this browser");

  let transparent: boolean | null = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (transparent === null) transparent = hasTransparency(ctx, canvas.width, canvas.height);

    if (transparent) {
      const png = canvas.toDataURL("image/png");
      if (dataUrlBytes(png) <= budget) return png;
      for (const q of [0.92, 0.85, 0.75]) {
        const webp = canvas.toDataURL("image/webp", q);
        // Browsers without a WebP encoder silently return PNG; only accept real WebP.
        if (webp.startsWith("data:image/webp") && dataUrlBytes(webp) <= budget) return webp;
      }
    } else {
      for (const q of [0.9, 0.82, 0.72, 0.6]) {
        const jpeg = canvas.toDataURL("image/jpeg", q);
        if (dataUrlBytes(jpeg) <= budget) return jpeg;
      }
    }
    ratio *= 0.75;
  }
  throw new Error(`"${file.name}" is too detailed to store in the browser. Try a smaller image.`);
}
