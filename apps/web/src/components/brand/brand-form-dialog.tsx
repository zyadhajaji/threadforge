"use client";

import { useCallback, useEffect, useState } from "react";
import { useDropzone } from "react-dropzone";
import { ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { ColorPaletteEditor, type PaletteColor } from "./color-palette";
import type { BrandView } from "./brand-card";

export type BrandFormValues = {
  name: string;
  description: string | null;
  colors: PaletteColor[];
  logoUrl: string | null;
};

const MAX_LOGO_BYTES = 1024 * 1024;

const STARTER_COLORS: PaletteColor[] = [
  { name: "Ink", hex: "#0A0A0F" },
  { name: "Amber", hex: "#F59E0B" },
];

export function BrandFormDialog({
  open,
  onOpenChange,
  brand,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When provided the dialog edits this brand, otherwise it creates one. */
  brand?: BrandView | null;
  onSubmit: (values: BrandFormValues) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [colors, setColors] = useState<PaletteColor[]>(STARTER_COLORS);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reset the form each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setName(brand?.name ?? "");
    setDescription(brand?.description ?? "");
    setColors(brand ? brand.colors : STARTER_COLORS);
    setLogoUrl(brand?.logoUrl ?? null);
    setError(null);
  }, [open, brand]);

  const onDrop = useCallback((accepted: File[]) => {
    const file = accepted[0];
    if (!file) return;
    if (file.size > MAX_LOGO_BYTES) {
      setError("Logo must be under 1 MB.");
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => setLogoUrl(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(file);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDropRejected: () => setError("Please upload a PNG, JPG, WebP or SVG image."),
    accept: { "image/png": [], "image/jpeg": [], "image/webp": [], "image/svg+xml": [] },
    multiple: false,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Give your brand a name.");
      return;
    }
    onSubmit({ name: trimmed, description: description.trim() || null, colors, logoUrl });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{brand ? "Edit brand" : "Create brand"}</DialogTitle>
            <DialogDescription>
              Your brand kit keeps logos and colors handy when designing mockups.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="brand-name">Name</Label>
            <Input
              id="brand-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Northside Supply Co."
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="brand-description">Description</Label>
            <Input
              id="brand-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Streetwear label from Portland"
            />
          </div>

          <div className="space-y-2">
            <Label>Color palette</Label>
            <ColorPaletteEditor value={colors} onChange={setColors} />
          </div>

          <div className="space-y-2">
            <Label>Logo (optional)</Label>
            {logoUrl ? (
              <div className="flex items-center gap-3 rounded-lg border p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logoUrl} alt="Logo preview" className="h-14 w-14 rounded-md border bg-muted object-contain" />
                <p className="flex-1 text-sm text-muted-foreground">Logo ready</p>
                <Button type="button" variant="ghost" size="sm" onClick={() => setLogoUrl(null)}>
                  <X className="mr-1 h-4 w-4" /> Remove
                </Button>
              </div>
            ) : (
              <div
                {...getRootProps()}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors",
                  isDragActive ? "border-primary bg-muted" : "hover:border-primary/50"
                )}
              >
                <input {...getInputProps()} />
                <ImagePlus className="h-5 w-5 text-muted-foreground" />
                <p className="text-sm font-medium">Drop a logo or click to browse</p>
                <p className="text-xs text-muted-foreground">PNG, JPG, WebP or SVG up to 1 MB</p>
              </div>
            )}
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{brand ? "Save changes" : "Create brand"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
