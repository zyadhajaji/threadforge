"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  BringToFront,
  Check,
  Copy,
  Crosshair,
  Download,
  Loader2,
  Maximize,
  Redo2,
  SendToBack,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { selectCanRedo, selectCanUndo, useEditor, type SaveStatus } from "@/hooks/useEditor";

interface ToolButtonProps {
  label: string;
  shortcut?: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  destructive?: boolean;
}

function ToolButton({ label, shortcut, onClick, disabled, children, destructive }: ToolButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={destructive ? "h-9 w-9 text-destructive hover:text-destructive" : "h-9 w-9"}
          onClick={onClick}
          disabled={disabled}
          aria-label={shortcut ? `${label} (${shortcut})` : label}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent className="text-xs">
        {label}
        {shortcut && <span className="ml-2 font-mono text-muted-foreground">{shortcut}</span>}
      </TooltipContent>
    </Tooltip>
  );
}

const STATUS: Record<SaveStatus, { label: string; icon: React.ReactNode } | null> = {
  idle: null,
  unsaved: { label: "Unsaved changes", icon: <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" /> },
  saving: { label: "Saving…", icon: <Loader2 className="h-4 w-4 animate-spin" /> },
  saved: { label: "Saved", icon: <Check className="h-4 w-4" /> },
  error: { label: "Save failed", icon: <AlertCircle className="h-4 w-4 text-destructive" /> },
};

export function SaveIndicator() {
  const status = useEditor((s) => s.saveStatus);
  const info = STATUS[status];
  return (
    <div className="flex min-w-[7.5rem] items-center gap-1.5 text-xs text-muted-foreground" role="status" aria-live="polite">
      {info ? (
        <>
          {info.icon}
          <span>{info.label}</span>
        </>
      ) : (
        <span>All changes saved</span>
      )}
    </div>
  );
}

interface EditorToolbarProps {
  name: string;
  templateName: string;
  backHref: string;
  hasSelection: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onCenter: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
  onExport: () => void;
}

export function EditorToolbar(props: EditorToolbarProps) {
  const canUndo = useEditor(selectCanUndo);
  const canRedo = useEditor(selectCanRedo);
  const zoom = useEditor((s) => s.zoom);
  const mod = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const sel = props.hasSelection;

  return (
    <div className="flex h-14 shrink-0 items-center gap-2 border-b bg-background px-3">
      <Button variant="ghost" size="icon" className="h-9 w-9" asChild>
        <Link href={props.backHref} aria-label="Back to mockups">
          <ArrowLeft className="h-4 w-4" />
        </Link>
      </Button>
      <div className="min-w-0 pr-2">
        <h1 className="truncate text-sm font-semibold leading-tight">{props.name}</h1>
        <p className="truncate text-xs text-muted-foreground">{props.templateName}</p>
      </div>

      <Separator orientation="vertical" className="h-6" />

      <div className="flex items-center" role="toolbar" aria-label="Edit">
        <ToolButton label="Undo" shortcut={`${mod}Z`} onClick={props.onUndo} disabled={!canUndo}>
          <Undo2 className="h-4 w-4" />
        </ToolButton>
        <ToolButton label="Redo" shortcut={`⇧${mod}Z`} onClick={props.onRedo} disabled={!canRedo}>
          <Redo2 className="h-4 w-4" />
        </ToolButton>
      </div>

      <Separator orientation="vertical" className="h-6" />

      <div className="flex items-center" role="toolbar" aria-label="Arrange">
        <ToolButton label="Bring forward" onClick={props.onBringForward} disabled={!sel}>
          <BringToFront className="h-4 w-4" />
        </ToolButton>
        <ToolButton label="Send backward" onClick={props.onSendBackward} disabled={!sel}>
          <SendToBack className="h-4 w-4" />
        </ToolButton>
        <ToolButton label="Center in print area" onClick={props.onCenter} disabled={!sel}>
          <Crosshair className="h-4 w-4" />
        </ToolButton>
        <ToolButton label="Duplicate" shortcut={`${mod}D`} onClick={props.onDuplicate} disabled={!sel}>
          <Copy className="h-4 w-4" />
        </ToolButton>
        <ToolButton label="Delete" shortcut="Del" onClick={props.onDelete} disabled={!sel} destructive>
          <Trash2 className="h-4 w-4" />
        </ToolButton>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <SaveIndicator />
        <Separator orientation="vertical" className="h-6" />
        <div className="hidden items-center md:flex" role="toolbar" aria-label="Zoom">
          <ToolButton label="Zoom out" onClick={props.onZoomOut}>
            <ZoomOut className="h-4 w-4" />
          </ToolButton>
          <span className="w-12 text-center font-mono text-xs tabular-nums text-muted-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <ToolButton label="Zoom in" onClick={props.onZoomIn}>
            <ZoomIn className="h-4 w-4" />
          </ToolButton>
          <ToolButton label="Fit to screen" onClick={props.onZoomFit}>
            <Maximize className="h-4 w-4" />
          </ToolButton>
        </div>
        <Button size="sm" onClick={props.onExport}>
          <Download className="mr-2 h-4 w-4" />
          Export
        </Button>
      </div>
    </div>
  );
}
