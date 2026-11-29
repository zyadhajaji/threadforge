import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ColorSwatches, type PaletteColor } from "./color-palette";

export type BrandView = {
  id: string;
  name: string;
  description: string | null;
  colors: PaletteColor[];
  logoUrl: string | null;
};

export function BrandCard({
  brand,
  onEdit,
  onDelete,
}: {
  brand: BrandView;
  onEdit?: (brand: BrandView) => void;
  onDelete?: (brand: BrandView) => void;
}) {
  const initial = brand.name.trim().charAt(0).toUpperCase() || "?";
  return (
    <div className="flex flex-col rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-center gap-4 p-5">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
          {brand.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brand.logoUrl} alt={`${brand.name} logo`} className="h-full w-full object-contain" />
          ) : (
            <span className="text-xl font-semibold text-muted-foreground">{initial}</span>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold">{brand.name}</h3>
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {brand.description || "No description"}
          </p>
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between border-t px-5 py-3">
        <ColorSwatches colors={brand.colors} />
        {(onEdit || onDelete) && (
          <div className="flex gap-1">
            {onEdit && (
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onEdit(brand)}>
                <Pencil className="h-4 w-4" />
                <span className="sr-only">Edit {brand.name}</span>
              </Button>
            )}
            {onDelete && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-destructive"
                onClick={() => onDelete(brand)}
              >
                <Trash2 className="h-4 w-4" />
                <span className="sr-only">Delete {brand.name}</span>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
