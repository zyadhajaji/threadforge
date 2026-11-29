"use client";

import { useEffect, useId, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Copy,
  Crosshair,
  Italic,
  MousePointer2,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { FONT_OPTIONS, type FontKey } from "@/lib/export";
import type { SelectionInfo, SelectionPatch } from "./canvas";

type Update = (patch: SelectionPatch, opts?: { commit?: "now" | "debounced" | "none" }) => void;

/** Numeric input that keeps a local draft while focused and applies on Enter/blur. */
function NumberField({
  label,
  value,
  onCommit,
  suffix,
  min,
  max,
  step = 1,
}: {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  suffix?: string;
  min?: number;
  max?: number;
  step?: number;
}) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

  const apply = () => {
    const n = Number(draft);
    if (draft.trim() === "" || Number.isNaN(n)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
    if (clamped !== value) onCommit(clamped);
    setDraft(String(clamped));
  };

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          value={draft}
          min={min}
          max={max}
          step={step}
          className={cn("h-9 font-mono text-xs tabular-nums", suffix && "pr-7")}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            apply();
          }}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") apply();
            if (e.key === "Escape") {
              setDraft(String(value));
              e.currentTarget.blur();
            }
          }}
        />
        {suffix && (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : "#000000";

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={hex}
          aria-label={`${label} picker`}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-9 w-9 shrink-0 cursor-pointer rounded-md border bg-background p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Input
          id={id}
          value={draft}
          className="h-9 font-mono text-xs uppercase"
          maxLength={7}
          onChange={(e) => {
            const v = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
            setDraft(v);
            if (/^#[0-9a-f]{6}$/i.test(v)) onChange(v.toUpperCase());
          }}
          onBlur={() => setDraft(value)}
        />
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{children}</h3>;
}

interface PropertiesPanelProps {
  selection: SelectionInfo | null;
  onUpdate: Update;
  onCenter: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export function PropertiesPanel({ selection, onUpdate, onCenter, onDuplicate, onDelete }: PropertiesPanelProps) {
  const textId = useId();

  if (!selection) {
    return (
      <div className="flex flex-col items-center rounded-xl border-2 border-dashed px-4 py-8 text-center">
        <MousePointer2 className="mb-2 h-5 w-5 text-muted-foreground" />
        <p className="text-xs text-muted-foreground">Select a layer to edit its properties.</p>
      </div>
    );
  }

  const single = selection.count === 1;
  const text = selection.text;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-medium">{selection.name}</p>
        <div className="flex shrink-0 items-center">
          {!selection.placeholder && (
            <>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onCenter} aria-label="Center in print area">
                <Crosshair className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onDuplicate} aria-label="Duplicate">
                <Copy className="h-4 w-4" />
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive hover:text-destructive"
            onClick={onDelete}
            aria-label="Delete"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {text && (
        <section className="space-y-3">
          <SectionTitle>Text</SectionTitle>
          <div className="space-y-1.5">
            <Label htmlFor={textId} className="text-xs text-muted-foreground">
              Content
            </Label>
            <textarea
              id={textId}
              value={text.value}
              rows={2}
              onChange={(e) => onUpdate({ text: e.target.value }, { commit: "debounced" })}
              className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Font</Label>
            <Select value={text.fontKey} onValueChange={(v) => onUpdate({ fontKey: v as FontKey }, { commit: "now" })}>
              <SelectTrigger className="h-9" aria-label="Font family">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FONT_OPTIONS.map((font) => (
                  <SelectItem key={font.key} value={font.key}>
                    {font.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label="Size"
              value={text.fontSize}
              min={6}
              max={600}
              suffix="px"
              onCommit={(fontSize) => onUpdate({ fontSize }, { commit: "now" })}
            />
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">Style</span>
              <div className="flex gap-1">
                <Button
                  variant={text.bold ? "secondary" : "outline"}
                  size="icon"
                  className="h-9 w-9"
                  aria-pressed={text.bold}
                  aria-label="Bold"
                  onClick={() => onUpdate({ bold: !text.bold }, { commit: "now" })}
                >
                  <Bold className="h-4 w-4" />
                </Button>
                <Button
                  variant={text.italic ? "secondary" : "outline"}
                  size="icon"
                  className="h-9 w-9"
                  aria-pressed={text.italic}
                  aria-label="Italic"
                  onClick={() => onUpdate({ italic: !text.italic }, { commit: "now" })}
                >
                  <Italic className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">Align</span>
            <div className="flex gap-1" role="group" aria-label="Text alignment">
              {(
                [
                  ["left", AlignLeft],
                  ["center", AlignCenter],
                  ["right", AlignRight],
                ] as const
              ).map(([align, Icon]) => (
                <Button
                  key={align}
                  variant={text.align === align ? "secondary" : "outline"}
                  size="icon"
                  className="h-9 w-9"
                  aria-pressed={text.align === align}
                  aria-label={`Align ${align}`}
                  onClick={() => onUpdate({ align }, { commit: "now" })}
                >
                  <Icon className="h-4 w-4" />
                </Button>
              ))}
            </div>
          </div>
          <ColorField label="Color" value={text.fill} onChange={(fill) => onUpdate({ fill }, { commit: "debounced" })} />
        </section>
      )}

      {single && !selection.placeholder && (
        <section className="space-y-3">
          <SectionTitle>Position &amp; size</SectionTitle>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="X" value={selection.x} suffix="px" onCommit={(x) => onUpdate({ x }, { commit: "now" })} />
            <NumberField label="Y" value={selection.y} suffix="px" onCommit={(y) => onUpdate({ y }, { commit: "now" })} />
            <NumberField
              label="Width"
              value={selection.width}
              min={1}
              max={5000}
              suffix="px"
              onCommit={(width) => onUpdate({ width }, { commit: "now" })}
            />
            <NumberField
              label="Height"
              value={selection.height}
              min={1}
              max={5000}
              suffix="px"
              onCommit={(height) => onUpdate({ height }, { commit: "now" })}
            />
            <NumberField
              label="Rotation"
              value={selection.angle}
              min={-360}
              max={360}
              suffix="°"
              onCommit={(angle) => onUpdate({ angle }, { commit: "now" })}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            X/Y: top-left of the layer from the print-area corner. Size is in print-area px; aspect ratio stays locked.
          </p>
        </section>
      )}

      {selection.placeholder && (
        <p className="text-xs text-muted-foreground">
          This layer couldn&apos;t be loaded (its image may be missing). It&apos;s kept unchanged in your design —
          delete it to remove it.
        </p>
      )}

      {single && !selection.placeholder && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <SectionTitle>Opacity</SectionTitle>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {Math.round(selection.opacity * 100)}%
            </span>
          </div>
          <Slider
            value={[Math.round(selection.opacity * 100)]}
            min={0}
            max={100}
            step={1}
            aria-label="Opacity"
            onValueChange={([v]) => onUpdate({ opacity: v / 100 }, { commit: "none" })}
            onValueCommit={([v]) => onUpdate({ opacity: v / 100 }, { commit: "now" })}
          />
        </section>
      )}

      {!single && (
        <p className="text-xs text-muted-foreground">
          {selection.count} layers selected. Move, scale or rotate them together on the canvas.
        </p>
      )}
    </div>
  );
}
