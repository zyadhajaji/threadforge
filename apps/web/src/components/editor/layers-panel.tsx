"use client";

import { useRef } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff, ImageIcon, ImagePlus, Layers, Loader2, Shapes, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useEditor, type LayerKind } from "@/hooks/useEditor";
import { ACCEPT_ATTR } from "./utils";

const KIND_ICON: Record<LayerKind, typeof Type> = { text: Type, image: ImageIcon, shape: Shapes };

interface LayersPanelProps {
  uploading: boolean;
  /** Adding layers is disabled until the canvas is ready (and forever if it failed to start). */
  disabled?: boolean;
  onAddText: () => void;
  onAddFiles: (files: File[]) => void;
  onSelect: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onMove: (id: string, direction: "up" | "down") => void;
}

export function LayersPanel({ uploading, disabled, onAddText, onAddFiles, onSelect, onToggleVisibility, onMove }: LayersPanelProps) {
  const layers = useEditor((s) => s.layers);
  const selectedIds = useEditor((s) => s.selectedIds);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex h-full flex-col">
      <section className="space-y-2 border-b p-4" aria-labelledby="add-heading">
        <h2 id="add-heading" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Add
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileRef.current?.click()}
            disabled={uploading || disabled}
            className="justify-start"
          >
            {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-2 h-4 w-4" />}
            Image
          </Button>
          <Button variant="outline" size="sm" onClick={onAddText} disabled={disabled} className="justify-start">
            <Type className="mr-2 h-4 w-4" />
            Text
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">PNG, JPG or SVG — or drop files on the canvas.</p>
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT_ATTR}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) onAddFiles(files);
          }}
        />
      </section>

      <section className="flex min-h-0 flex-1 flex-col" aria-labelledby="layers-heading">
        <div className="flex items-center justify-between px-4 pb-2 pt-4">
          <h2 id="layers-heading" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Layers
          </h2>
          <span className="text-xs text-muted-foreground">{layers.length}</span>
        </div>

        {layers.length === 0 ? (
          <div className="mx-4 flex flex-col items-center rounded-xl border-2 border-dashed px-4 py-8 text-center">
            <Layers className="mb-2 h-5 w-5 text-muted-foreground" />
            <p className="text-xs text-muted-foreground">No layers yet. Add an image or text to start designing.</p>
          </div>
        ) : (
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-4" aria-label="Layers, top first">
            {layers.map((layer, index) => {
              const Icon = KIND_ICON[layer.kind];
              const selected = selectedIds.includes(layer.id);
              return (
                <li
                  key={layer.id}
                  className={cn(
                    "group flex items-center gap-1 rounded-md pr-1 transition-colors",
                    selected ? "bg-muted" : "hover:bg-muted/60"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(layer.id)}
                    disabled={!layer.visible}
                    aria-pressed={selected}
                    className={cn(
                      "flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      !layer.visible && "text-muted-foreground line-through"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className={cn("truncate", selected && "font-medium")}>{layer.name}</span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => onMove(layer.id, "up")}
                    disabled={index === 0}
                    aria-label={`Move ${layer.name} up`}
                  >
                    <ChevronUp className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => onMove(layer.id, "down")}
                    disabled={index === layers.length - 1}
                    aria-label={`Move ${layer.name} down`}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => onToggleVisibility(layer.id)}
                    aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                    aria-pressed={!layer.visible}
                  >
                    {layer.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
