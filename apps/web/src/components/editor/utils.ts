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

/**
 * Normalize an uploaded design file into a data URL suitable for the canvas:
 * - SVGs are rasterized to PNG (consistent sizing across browsers),
 * - large rasters are downscaled so mockups stay small enough to persist.
 */
export async function prepareImageFile(file: File, maxSide = 1600): Promise<string> {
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
  } else if (Math.max(width, height) <= maxSide) {
    return dataUrl;
  }

  const ratio = isSvg ? maxSide / Math.max(width, height) : Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const keepJpeg = !isSvg && file.type === "image/jpeg";
  return canvas.toDataURL(keepJpeg ? "image/jpeg" : "image/png", 0.9);
}
