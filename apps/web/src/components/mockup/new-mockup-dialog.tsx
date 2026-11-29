"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { GarmentPreview } from "@/components/mockup/garment-preview";
import { GARMENT_COLORS, TEMPLATES, type GarmentTemplate } from "@/lib/templates";
import { IS_DEMO } from "@/lib/demo";
import { createMockup } from "@/lib/local-store";
import { cn } from "@/lib/utils";

interface NewMockupDialogProps {
  /** Optional custom trigger label (defaults to "New mockup"). */
  label?: string;
}

export function NewMockupDialog({ label = "New mockup" }: NewMockupDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [template, setTemplate] = useState<GarmentTemplate | null>(null);
  const [color, setColor] = useState(GARMENT_COLORS[0]?.hex ?? "#FFFFFF");
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setTemplate(null);
    setColor(GARMENT_COLORS[0]?.hex ?? "#FFFFFF");
    setName("");
    setPending(false);
    setError(null);
  }

  async function handleCreate() {
    if (!template) return;
    const mockupName = name.trim() || `Untitled ${template.name}`;
    setPending(true);
    setError(null);

    try {
      let id: string;
      if (IS_DEMO) {
        id = createMockup({ name: mockupName, templateSlug: template.slug, garmentColor: color }).id;
      } else {
        const res = await fetch("/api/mockups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: mockupName, templateSlug: template.slug, garmentColor: color }),
        });
        const json = (await res.json()) as { success: boolean; data?: { id: string }; error?: unknown };
        if (!res.ok || !json.success || !json.data) {
          throw new Error(typeof json.error === "string" ? json.error : "Could not create mockup");
        }
        id = json.data.id;
      }
      router.push(`/dashboard/editor/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create mockup");
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>New mockup</DialogTitle>
          <DialogDescription>Pick a garment template to start designing on.</DialogDescription>
        </DialogHeader>

        <ScrollArea className="h-[min(30rem,50vh)] rounded-lg border">
          <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 lg:grid-cols-4">
            {TEMPLATES.map((tpl) => {
              const selected = template?.slug === tpl.slug;
              return (
                <button
                  key={tpl.slug}
                  type="button"
                  onClick={() => setTemplate(tpl)}
                  aria-pressed={selected}
                  className={cn(
                    "group relative overflow-hidden rounded-xl border bg-card text-left shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selected && "ring-2 ring-primary"
                  )}
                >
                  <div className="aspect-square bg-muted p-2">
                    <GarmentPreview imageUrl={tpl.imageUrl} color={selected ? color : undefined} alt={tpl.name} />
                  </div>
                  <p className="truncate px-2 py-2 text-xs font-medium">{tpl.name}</p>
                  {selected && (
                    <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </ScrollArea>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="mockup-name">Name</Label>
            <Input
              id="mockup-name"
              placeholder={template ? `Untitled ${template.name}` : "Untitled mockup"}
              value={name}
              maxLength={128}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Garment color</Label>
            <div className="flex flex-wrap gap-2">
              {GARMENT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={c.name}
                  aria-label={c.name}
                  aria-pressed={color === c.hex}
                  onClick={() => setColor(c.hex)}
                  className={cn(
                    "h-8 w-8 rounded-full border shadow-sm transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    color === c.hex && "ring-2 ring-primary ring-offset-2 ring-offset-background"
                  )}
                  // User-selectable color swatch: dynamic value.
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={handleCreate} disabled={!template || pending}>
            {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Create mockup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
