"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { TEMPLATES, type GarmentTemplate, type TemplateCategory } from "@/lib/templates";

const CATEGORY_LABELS: Partial<Record<TemplateCategory, string>> = {
  TSHIRT: "T-Shirts",
  HOODIE: "Hoodies",
  SWEATSHIRT: "Sweatshirts",
  LONGSLEEVE: "Long Sleeve",
  TANKTOP: "Tank Tops",
  HAT: "Hats",
  JOGGERS: "Joggers",
  SHORTS: "Shorts",
  JACKET: "Jackets",
  DRESS: "Dresses",
  ACCESSORIES: "Accessories",
};

interface TemplateGalleryProps {
  /** Defaults to every built-in template. */
  templates?: GarmentTemplate[];
  /** Slug of the currently selected template. */
  selected?: string;
  onSelect: (slug: string) => void;
  className?: string;
}

export function TemplateGallery({
  templates = TEMPLATES,
  selected,
  onSelect,
  className,
}: TemplateGalleryProps) {
  const [category, setCategory] = useState<TemplateCategory | "ALL">("ALL");

  // Only show tabs for categories that actually have templates.
  const categories = useMemo(() => {
    const present = Array.from(new Set(templates.map((t) => t.category)));
    return [
      { label: "All", value: "ALL" as const },
      ...present.map((value) => ({ label: CATEGORY_LABELS[value] ?? value, value })),
    ];
  }, [templates]);

  const filtered = category === "ALL" ? templates : templates.filter((t) => t.category === category);

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Garment category">
        {categories.map((c) => (
          <button
            key={c.value}
            type="button"
            role="tab"
            aria-selected={category === c.value}
            onClick={() => setCategory(c.value)}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium transition-colors",
              category === c.value
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            )}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {filtered.map((template) => (
          <button
            key={template.slug}
            type="button"
            onClick={() => onSelect(template.slug)}
            aria-pressed={selected === template.slug}
            className={cn(
              "group flex flex-col overflow-hidden rounded-xl border-2 bg-card text-left transition-all hover:shadow-md",
              selected === template.slug
                ? "border-primary shadow-md"
                : "border-border hover:border-primary/40"
            )}
          >
            <div className="flex aspect-[5/6] items-center justify-center bg-muted p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={template.imageUrl}
                alt={template.name}
                loading="lazy"
                draggable={false}
                className="h-full w-full object-contain transition-transform group-hover:scale-[1.03]"
              />
            </div>
            <p className="truncate px-3 py-2 text-xs font-medium">{template.name}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
