"use client";

import { useEffect, useState } from "react";
import { Palette, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  createBrand,
  deleteBrand,
  listBrands,
  updateBrand,
  type LocalBrand,
} from "@/lib/local-store";
import { BrandCard, type BrandView } from "./brand-card";
import { BrandFormDialog, type BrandFormValues } from "./brand-form-dialog";

const toView = (b: LocalBrand): BrandView => ({
  id: b.id,
  name: b.name,
  description: b.description,
  colors: b.colors,
  logoUrl: b.logoDataUrl,
});

/** Demo-mode brand kit manager: brands live in the browser via local-store. */
export function BrandsManager() {
  const [brands, setBrands] = useState<LocalBrand[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<BrandView | null>(null);

  const refresh = () => setBrands(listBrands());

  useEffect(() => {
    refresh();
    setLoaded(true);
  }, []);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const handleSubmit = (values: BrandFormValues) => {
    const payload = {
      name: values.name,
      description: values.description,
      colors: values.colors,
      logoDataUrl: values.logoUrl,
    };
    if (editing) updateBrand(editing.id, payload);
    else createBrand(payload);
    refresh();
  };

  const handleDelete = (brand: BrandView) => {
    if (!window.confirm(`Delete "${brand.name}"? Mockups using it will keep working.`)) return;
    deleteBrand(brand.id);
    refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Brands</h1>
          <p className="text-sm text-muted-foreground">
            Logos and color palettes for each label you design for.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          New brand
        </Button>
      </div>

      {loaded && brands.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border-2 border-dashed py-20 text-center">
          <Palette className="mb-3 h-8 w-8 text-muted-foreground" />
          <h2 className="text-base font-medium">No brands yet</h2>
          <p className="mb-4 mt-1 max-w-sm text-sm text-muted-foreground">
            Create a brand kit to keep your logo and colors one click away in the editor.
          </p>
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Create your first brand
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {brands.map((b) => (
            <BrandCard
              key={b.id}
              brand={toView(b)}
              onEdit={(v) => {
                setEditing(v);
                setDialogOpen(true);
              }}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      <BrandFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        brand={editing}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
