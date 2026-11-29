"use client";

import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PaletteColor = { name: string; hex: string };

/** Read-only row of color swatches. */
export function ColorSwatches({
  colors,
  max = 6,
  className,
}: {
  colors: PaletteColor[];
  max?: number;
  className?: string;
}) {
  if (colors.length === 0) {
    return <p className={cn("text-xs text-muted-foreground", className)}>No colors yet</p>;
  }
  const shown = colors.slice(0, max);
  const extra = colors.length - shown.length;
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      {shown.map((c, i) => (
        <span
          key={`${c.hex}-${i}`}
          title={`${c.name} ${c.hex}`}
          className="h-6 w-6 rounded-full border border-border shadow-sm"
          style={{ backgroundColor: c.hex }}
        />
      ))}
      {extra > 0 && <span className="text-xs text-muted-foreground">+{extra}</span>}
    </div>
  );
}

const DEFAULT_NEW_COLORS = ["#0A0A0F", "#F59E0B", "#2F5BD3", "#EF4444", "#24503A", "#F3EAD3"];

/** Editable palette: native color inputs, add/remove swatches. */
export function ColorPaletteEditor({
  value,
  onChange,
  max = 8,
}: {
  value: PaletteColor[];
  onChange: (colors: PaletteColor[]) => void;
  max?: number;
}) {
  const update = (index: number, hex: string) =>
    onChange(value.map((c, i) => (i === index ? { ...c, hex: hex.toUpperCase() } : c)));

  const add = () => {
    const hex = DEFAULT_NEW_COLORS[value.length % DEFAULT_NEW_COLORS.length];
    onChange([...value, { name: `Color ${value.length + 1}`, hex }]);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {value.map((c, i) => (
          <div key={i} className="group relative">
            <label
              className="block h-9 w-9 cursor-pointer overflow-hidden rounded-full border border-border shadow-sm"
              style={{ backgroundColor: c.hex }}
              title={c.hex}
            >
              <span className="sr-only">Color {i + 1}</span>
              <input
                type="color"
                value={c.hex}
                onChange={(e) => update(i, e.target.value)}
                className="h-full w-full cursor-pointer opacity-0"
              />
            </label>
            <button
              type="button"
              aria-label={`Remove color ${c.hex}`}
              onClick={() => onChange(value.filter((_, idx) => idx !== i))}
              className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-foreground text-background group-hover:flex group-focus-within:flex"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </div>
        ))}
        {value.length < max && (
          <Button type="button" variant="outline" size="icon" className="h-9 w-9 rounded-full" onClick={add}>
            <Plus className="h-4 w-4" />
            <span className="sr-only">Add color</span>
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {value.length === 0
          ? "Add the colors that define your brand."
          : value.map((c) => c.hex).join("  ·  ")}
      </p>
    </div>
  );
}
