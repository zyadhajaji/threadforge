import Image from "next/image";
import { cn } from "@/lib/utils";

interface GarmentPreviewProps {
  /** Template SVG URL (white garment on a transparent background). */
  imageUrl: string;
  /** Hex color the garment is tinted with. */
  color?: string;
  alt: string;
  className?: string;
}

/**
 * Static preview of a blank garment in a given color. The SVG is drawn first, then a
 * color layer masked to the garment's silhouette is multiplied over it, so white areas
 * take the color and the grey shading is kept (same idea as the editor's BlendColor filter).
 */
export function GarmentPreview({ imageUrl, color = "#FFFFFF", alt, className }: GarmentPreviewProps) {
  const tinted = color.toUpperCase() !== "#FFFFFF";
  const mask = `url("${imageUrl}")`;

  return (
    <div className={cn("relative h-full w-full", className)}>
      <Image src={imageUrl} alt={alt} fill unoptimized className="object-contain" />
      {tinted && (
        <div
          aria-hidden
          className="absolute inset-0 mix-blend-multiply"
          // Dynamic values (user-picked color, per-template mask) can't be Tailwind classes.
          style={{
            backgroundColor: color,
            maskImage: mask,
            WebkitMaskImage: mask,
            maskSize: "contain",
            WebkitMaskSize: "contain",
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
            maskPosition: "center",
            WebkitMaskPosition: "center",
          }}
        />
      )}
    </div>
  );
}
