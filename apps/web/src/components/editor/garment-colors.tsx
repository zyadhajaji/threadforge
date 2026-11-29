"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type GarmentColor = { name: string; hex: string };

/** Relative luminance, used to pick a readable check mark over a swatch. */
export function isLightColor(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
}

interface SwatchProps {
  color: GarmentColor;
  selected: boolean;
  onClick: () => void;
  role?: "radio" | "checkbox";
}

export function Swatch({ color, selected, onClick, role = "radio" }: SwatchProps) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      aria-label={color.name}
      title={color.name}
      onClick={onClick}
      className={cn(
        "relative flex h-8 w-8 items-center justify-center rounded-full border shadow-sm transition-transform",
        "hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        selected && "ring-2 ring-foreground ring-offset-2 ring-offset-background"
      )}
      // Swatch fill is data-driven; a Tailwind class can't express an arbitrary runtime hex.
      style={{ backgroundColor: color.hex }}
    >
      {selected && (
        <Check className={cn("h-4 w-4", isLightColor(color.hex) ? "text-zinc-900" : "text-white")} aria-hidden />
      )}
    </button>
  );
}

interface GarmentColorsProps {
  colors: GarmentColor[];
  value: string;
  onChange: (hex: string) => void;
}

export function GarmentColors({ colors, value, onChange }: GarmentColorsProps) {
  const current = colors.find((c) => c.hex.toUpperCase() === value.toUpperCase());
  return (
    <section className="space-y-3" aria-labelledby="garment-color-heading">
      <div className="flex items-baseline justify-between">
        <h2 id="garment-color-heading" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Garment color
        </h2>
        <span className="text-xs text-muted-foreground">{current?.name ?? value}</span>
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Garment color">
        {colors.map((color) => (
          <Swatch
            key={color.hex}
            color={color}
            selected={color.hex.toUpperCase() === value.toUpperCase()}
            onClick={() => onChange(color.hex)}
          />
        ))}
      </div>
    </section>
  );
}
