"use client";

import { useState } from "react";
import { Download, Loader2, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { EXPORT_BACKGROUNDS, type ExportBackground, type ExportFormat } from "@/lib/export";
import { Swatch, type GarmentColor } from "./garment-colors";

export type ExportRequest = {
  format: ExportFormat;
  scale: number;
  background: ExportBackground;
};

interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  logicalWidth: number;
  logicalHeight: number;
  colors: GarmentColor[];
  currentColor: string;
  onExportSingle: (req: ExportRequest) => Promise<void>;
  onExportColorways: (
    req: ExportRequest & { colors: GarmentColor[] },
    onProgress: (done: number, total: number) => void
  ) => Promise<void>;
}

function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg border bg-muted p-1" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-md px-2 py-1.5 text-sm font-medium transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              value === o.value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {o.label}
            {o.hint && <span className="block font-mono text-xs font-normal text-muted-foreground">{o.hint}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ExportDialog({
  open,
  onOpenChange,
  logicalWidth,
  logicalHeight,
  colors,
  currentColor,
  onExportSingle,
  onExportColorways,
}: ExportDialogProps) {
  const [tab, setTab] = useState<"single" | "colorways">("single");
  const [format, setFormat] = useState<ExportFormat>("png");
  const [scale, setScale] = useState(2);
  const [background, setBackground] = useState<ExportBackground>("transparent");
  const [selected, setSelected] = useState<string[]>(() => colors.map((c) => c.hex));
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const req: ExportRequest = { format, scale, background };
  const chosen = colors.filter((c) => selected.includes(c.hex));
  const currentName = colors.find((c) => c.hex.toUpperCase() === currentColor.toUpperCase())?.name ?? currentColor;

  const run = async () => {
    setBusy(true);
    setError(null);
    setProgress(null);
    try {
      if (tab === "single") await onExportSingle(req);
      else await onExportColorways({ ...req, colors: chosen }, (done, total) => setProgress({ done, total }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  };

  const toggle = (hex: string) =>
    setSelected((prev) => (prev.includes(hex) ? prev.filter((h) => h !== hex) : [...prev, hex]));

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export mockup</DialogTitle>
          <DialogDescription>Rendered without the print-area guide.</DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as "single" | "colorways")}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="single">This colorway</TabsTrigger>
            <TabsTrigger value="colorways">All colorways</TabsTrigger>
          </TabsList>

          <div className="mt-4 space-y-4">
            <Segmented
              label="Format"
              value={format}
              onChange={setFormat}
              options={[
                { value: "png", label: "PNG" },
                { value: "webp", label: "WebP" },
              ]}
            />
            <Segmented
              label="Size"
              value={scale}
              onChange={setScale}
              options={[1, 2, 3].map((s) => ({
                value: s,
                label: `${s}x`,
                hint: `${logicalWidth * s}×${logicalHeight * s}`,
              }))}
            />
            <Segmented
              label="Background"
              value={background}
              onChange={setBackground}
              options={(Object.keys(EXPORT_BACKGROUNDS) as ExportBackground[]).map((key) => ({
                value: key,
                label: EXPORT_BACKGROUNDS[key].label,
              }))}
            />
          </div>

          <TabsContent value="single" className="mt-4">
            <p className="text-sm text-muted-foreground">
              Exports the current design on <span className="font-medium text-foreground">{currentName}</span>.
            </p>
          </TabsContent>

          <TabsContent value="colorways" className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Colorways · {chosen.length} of {colors.length}
              </span>
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setSelected(colors.map((c) => c.hex))}>
                  All
                </Button>
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setSelected([])}>
                  None
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Colorways to export">
              {colors.map((c) => (
                <Swatch key={c.hex} color={c} role="checkbox" selected={selected.includes(c.hex)} onClick={() => toggle(c.hex)} />
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              Renders the same design on every selected garment color and downloads a .zip.
            </p>
          </TabsContent>
        </Tabs>

        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={run} disabled={busy || (tab === "colorways" && chosen.length === 0)}>
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : tab === "single" ? (
              <Download className="mr-2 h-4 w-4" />
            ) : (
              <Package className="mr-2 h-4 w-4" />
            )}
            {busy
              ? progress
                ? `Rendering ${progress.done}/${progress.total}…`
                : "Rendering…"
              : tab === "single"
                ? "Download"
                : `Download ${chosen.length} as .zip`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
