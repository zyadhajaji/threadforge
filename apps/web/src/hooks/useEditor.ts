"use client";

import { create } from "zustand";

/** A serialized editor state used for undo/redo and autosave. */
export type EditorSnapshot = {
  /** JSON string of the design layers (`{ version, objects }`), garment excluded. */
  json: string;
  garmentColor: string;
};

export type LayerKind = "text" | "image" | "shape";

export type LayerInfo = {
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
};

export type SaveStatus = "idle" | "unsaved" | "saving" | "saved" | "error";

const HISTORY_LIMIT = 60;
/**
 * Snapshots embed image data URLs, so cap history by size too: ~2 bytes per
 * UTF-16 char, 40 MB keeps memory sane even with several large images.
 */
const HISTORY_CHAR_BUDGET = 20_000_000;

function snapshotSize(s: EditorSnapshot) {
  return s.json.length + s.garmentColor.length;
}

/** Drop the oldest past entries (and farthest future ones) until history fits the budget. */
function fitHistory(past: EditorSnapshot[], present: EditorSnapshot, future: EditorSnapshot[]) {
  let p = past.slice(-HISTORY_LIMIT);
  let f = future.slice(0, HISTORY_LIMIT);
  let total = snapshotSize(present) + [...p, ...f].reduce((n, s) => n + snapshotSize(s), 0);
  while (total > HISTORY_CHAR_BUDGET && (p.length || f.length)) {
    if (p.length >= f.length) {
      total -= snapshotSize(p[0]);
      p = p.slice(1);
    } else {
      total -= snapshotSize(f[f.length - 1]);
      f = f.slice(0, -1);
    }
  }
  return { past: p, future: f };
}

interface EditorState {
  /** Id of the mockup this store currently belongs to (guards late async writes). */
  ownerId: string | null;
  past: EditorSnapshot[];
  present: EditorSnapshot | null;
  future: EditorSnapshot[];
  /** Increments on every commit/undo/redo so subscribers (autosave) can react. */
  revision: number;

  saveStatus: SaveStatus;
  lastSavedAt: number | null;

  layers: LayerInfo[];
  selectedIds: string[];
  garmentColor: string;
  zoom: number;

  /** Reset history to a single initial snapshot (does not trigger autosave). */
  init: (snapshot: EditorSnapshot) => void;
  setOwner: (id: string | null) => void;
  /** Record a new state. No-op if identical to the present one. */
  commit: (snapshot: EditorSnapshot) => void;
  /** Move back one step; returns the snapshot to restore, or null. */
  undo: () => EditorSnapshot | null;
  /** Move forward one step; returns the snapshot to restore, or null. */
  redo: () => EditorSnapshot | null;

  setSaveStatus: (status: SaveStatus) => void;
  setLayers: (layers: LayerInfo[]) => void;
  setSelectedIds: (ids: string[]) => void;
  setGarmentColor: (hex: string) => void;
  setZoom: (zoom: number) => void;
  reset: () => void;
}

const initialState = {
  ownerId: null as string | null,
  past: [] as EditorSnapshot[],
  present: null as EditorSnapshot | null,
  future: [] as EditorSnapshot[],
  revision: 0,
  saveStatus: "idle" as SaveStatus,
  lastSavedAt: null as number | null,
  layers: [] as LayerInfo[],
  selectedIds: [] as string[],
  garmentColor: "#FFFFFF",
  zoom: 1,
};

function sameSnapshot(a: EditorSnapshot | null, b: EditorSnapshot | null) {
  return !!a && !!b && a.json === b.json && a.garmentColor === b.garmentColor;
}

export const useEditor = create<EditorState>()((set, get) => ({
  ...initialState,

  init: (snapshot) =>
    set({
      past: [],
      present: snapshot,
      future: [],
      revision: 0,
      garmentColor: snapshot.garmentColor,
      saveStatus: "idle",
    }),

  commit: (snapshot) => {
    const { present, past, revision } = get();
    if (sameSnapshot(present, snapshot)) return;
    set({
      ...fitHistory(present ? [...past, present] : past, snapshot, []),
      present: snapshot,
      revision: revision + 1,
      garmentColor: snapshot.garmentColor,
    });
  },

  undo: () => {
    const { past, present, future, revision } = get();
    if (!past.length || !present) return null;
    const previous = past[past.length - 1];
    set({
      ...fitHistory(past.slice(0, -1), previous, [present, ...future]),
      present: previous,
      revision: revision + 1,
      garmentColor: previous.garmentColor,
    });
    return previous;
  },

  redo: () => {
    const { past, present, future, revision } = get();
    if (!future.length || !present) return null;
    const next = future[0];
    set({
      ...fitHistory([...past, present], next, future.slice(1)),
      present: next,
      revision: revision + 1,
      garmentColor: next.garmentColor,
    });
    return next;
  },

  setOwner: (ownerId) => set({ ownerId }),
  setSaveStatus: (saveStatus) =>
    set(saveStatus === "saved" ? { saveStatus, lastSavedAt: Date.now() } : { saveStatus }),
  setLayers: (layers) => set({ layers }),
  setSelectedIds: (selectedIds) => set({ selectedIds }),
  setGarmentColor: (garmentColor) => set({ garmentColor }),
  setZoom: (zoom) => set({ zoom }),
  reset: () => set(initialState),
}));

export const selectCanUndo = (s: EditorState) => s.past.length > 0;
export const selectCanRedo = (s: EditorState) => s.future.length > 0;
