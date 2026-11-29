/**
 * Data adapter for the editor page: demo mode reads/writes localStorage,
 * otherwise the single-mockup API. The editor UI doesn't care which.
 */
import { IS_DEMO } from "@/lib/demo";
import { getMockup, updateMockup } from "@/lib/local-store";
import { getTemplate, type GarmentTemplate } from "@/lib/templates";
import type { DesignJson } from "@/lib/export";
import type { EditorMockup, EditorSavePayload, EditorSaveResult } from "@/components/editor/mockup-editor";
import { prepareImageFile } from "@/components/editor/utils";

export type LoadedMockup = { mockup: EditorMockup; template: GarmentTemplate };

export type LoadResult =
  | { status: "ok"; data: LoadedMockup }
  | { status: "not-found" }
  | { status: "error"; message: string };

export interface MockupSource {
  load(id: string): Promise<LoadResult>;
  save(id: string, payload: EditorSavePayload): Promise<EditorSaveResult | void>;
  uploadImage(file: File): Promise<string>;
}

function resolve(raw: {
  id: string;
  name: string;
  garmentColor?: string | null;
  canvasJson: unknown;
  templateSlug: string;
}): LoadResult {
  const template = getTemplate(raw.templateSlug);
  if (!template) return { status: "error", message: `Unknown garment template "${raw.templateSlug}".` };
  const json = raw.canvasJson && typeof raw.canvasJson === "object" ? (raw.canvasJson as DesignJson) : null;
  return {
    status: "ok",
    data: {
      template,
      mockup: { id: raw.id, name: raw.name, garmentColor: raw.garmentColor || "#FFFFFF", canvasJson: json },
    },
  };
}

const localSource: MockupSource = {
  async load(id) {
    const m = getMockup(id);
    if (!m) return { status: "not-found" };
    return resolve(m);
  },
  async save(id, payload) {
    // Errors from local-store already carry user-facing messages (quota, unavailable storage).
    const updated = updateMockup(id, {
      canvasJson: payload.canvasJson,
      garmentColor: payload.garmentColor,
      ...(payload.previewDataUrl !== undefined && { previewDataUrl: payload.previewDataUrl }),
    });
    if (!updated) throw new Error("This mockup no longer exists");
    if (payload.previewDataUrl && updated.previewDataUrl === null) {
      return { warning: "Saved, but browser storage is nearly full, so the thumbnail was skipped." };
    }
  },
  uploadImage: (file) => prepareImageFile(file),
};

async function readJson<T>(res: Response): Promise<{ success: boolean; data?: T; error?: unknown }> {
  try {
    return (await res.json()) as { success: boolean; data?: T; error?: unknown };
  } catch {
    return { success: false, error: res.statusText };
  }
}

const apiSource: MockupSource = {
  async load(id) {
    const res = await fetch(`/api/mockups/${encodeURIComponent(id)}`, { cache: "no-store" });
    if (res.status === 404) return { status: "not-found" };
    const body = await readJson<{
      id: string;
      name: string;
      garmentColor?: string | null;
      canvasJson: unknown;
      template: { slug: string };
    }>(res);
    if (!res.ok || !body.success || !body.data) {
      return { status: "error", message: typeof body.error === "string" ? body.error : "Could not load mockup" };
    }
    return resolve({ ...body.data, templateSlug: body.data.template.slug });
  },
  async save(id, payload) {
    // Previews are not uploaded on every autosave; the canvas JSON is the source of truth.
    const res = await fetch(`/api/mockups/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ canvasJson: payload.canvasJson, garmentColor: payload.garmentColor }),
    });
    if (!res.ok) {
      const body = await readJson(res);
      throw new Error(typeof body.error === "string" ? body.error : `Save failed (${res.status})`);
    }
  },
  async uploadImage(file) {
    const base64 = await prepareImageFile(file);
    const res = await fetch("/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base64, folder: "designs" }),
    });
    const body = await readJson<{ url: string }>(res);
    if (!res.ok || !body.success || !body.data?.url) throw new Error("Upload failed");
    return body.data.url;
  },
};

export function getMockupSource(): MockupSource {
  return IS_DEMO ? localSource : apiSource;
}
