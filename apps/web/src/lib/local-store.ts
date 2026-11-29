/**
 * Browser-only persistence for demo mode. Everything is stored in localStorage
 * under the `threadforge:` prefix. All functions are safe to import on the server:
 * reads return empty results and writes are no-ops when `window` is undefined.
 *
 * Writes throw `StorageQuotaError` / `StorageUnavailableError` with user-facing messages.
 * Unreadable (corrupt) values are backed up under `threadforge:backup:<key>:<ts>` before
 * they can be overwritten.
 */

export type LocalMockup = {
  id: string;
  name: string;
  templateSlug: string;
  garmentColor: string; // hex
  canvasJson: Record<string, unknown> | null;
  previewDataUrl: string | null;
  brandId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type LocalBrand = {
  id: string;
  name: string;
  description: string | null;
  colors: { name: string; hex: string }[];
  logoDataUrl: string | null;
  createdAt: string;
};

const PREFIX = "threadforge:";
const MOCKUPS_KEY = `${PREFIX}mockups`;
const BRANDS_KEY = `${PREFIX}brands`;

/** Thrown when the browser refuses a write because storage is full. */
export class StorageQuotaError extends Error {
  constructor(message = "Browser storage is full — remove large images or old mockups and try again.") {
    super(message);
    this.name = "StorageQuotaError";
  }
}

/** Thrown when localStorage can't be used (blocked cookies, private mode, corrupt data that couldn't be backed up). */
export class StorageUnavailableError extends Error {
  constructor(message = "Browser storage is unavailable, so changes can't be saved.") {
    super(message);
    this.name = "StorageUnavailableError";
  }
}

export function isQuotaError(err: unknown) {
  if (err instanceof StorageQuotaError) return true;
  if (!(err instanceof DOMException)) return false;
  return err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED" || err.code === 22;
}

/** Returns localStorage, or null on the server / when access throws (SecurityError). */
function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Keys whose stored value is unreadable and could not be backed up — never overwrite those. */
const unbackedCorrupt = new Set<string>();
/** Raw values already backed up this session (avoid a new backup on every read). */
const backedUp = new Map<string, string>();

function backupCorrupt(ls: Storage, key: string, raw: string) {
  if (backedUp.get(key) === raw) return;
  try {
    const prefix = `${PREFIX}backup:${key.slice(PREFIX.length)}:`;
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k?.startsWith(prefix) && ls.getItem(k) === raw) {
        // Already backed up (e.g. by an earlier page load).
        backedUp.set(key, raw);
        unbackedCorrupt.delete(key);
        return;
      }
    }
    ls.setItem(`${PREFIX}backup:${key.slice(PREFIX.length)}:${Date.now()}`, raw);
    backedUp.set(key, raw);
    unbackedCorrupt.delete(key);
  } catch {
    unbackedCorrupt.add(key);
  }
}

function read<T>(key: string): T[] {
  const ls = storage();
  if (!ls) return [];
  let raw: string | null;
  try {
    raw = ls.getItem(key);
  } catch {
    return [];
  }
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as T[];
  } catch {
    // fall through: corrupt
  }
  // Unreadable data: keep a copy before any later write replaces it.
  backupCorrupt(ls, key, raw);
  return [];
}

function write<T>(key: string, items: T[]) {
  const ls = storage();
  if (!ls) {
    if (typeof window === "undefined") return;
    throw new StorageUnavailableError();
  }
  if (unbackedCorrupt.has(key)) {
    throw new StorageUnavailableError(
      "Saved data in this browser is unreadable and couldn't be backed up, so it was left untouched."
    );
  }
  try {
    ls.setItem(key, JSON.stringify(items));
  } catch (err) {
    if (isQuotaError(err)) throw new StorageQuotaError();
    throw new StorageUnavailableError();
  }
}

function newId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function byNewest<T extends { updatedAt?: string; createdAt: string }>(a: T, b: T) {
  return (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt);
}

// ─── Mockups ─────────────────────────────────────────────────────────────────

export function listMockups(): LocalMockup[] {
  return read<LocalMockup>(MOCKUPS_KEY).sort(byNewest);
}

export function getMockup(id: string): LocalMockup | null {
  return read<LocalMockup>(MOCKUPS_KEY).find((m) => m.id === id) ?? null;
}

export function createMockup(input: {
  name: string;
  templateSlug: string;
  garmentColor?: string;
  brandId?: string | null;
}): LocalMockup {
  const now = new Date().toISOString();
  const mockup: LocalMockup = {
    id: newId(),
    name: input.name,
    templateSlug: input.templateSlug,
    garmentColor: input.garmentColor ?? "#FFFFFF",
    canvasJson: null,
    previewDataUrl: null,
    brandId: input.brandId ?? null,
    createdAt: now,
    updatedAt: now,
  };
  write(MOCKUPS_KEY, [mockup, ...read<LocalMockup>(MOCKUPS_KEY)]);
  return mockup;
}

export function updateMockup(
  id: string,
  patch: Partial<Omit<LocalMockup, "id" | "createdAt">>
): LocalMockup | null {
  const items = read<LocalMockup>(MOCKUPS_KEY);
  const index = items.findIndex((m) => m.id === id);
  if (index === -1) return null;
  const updated: LocalMockup = {
    ...items[index],
    ...patch,
    id: items[index].id,
    createdAt: items[index].createdAt,
    updatedAt: patch.updatedAt ?? new Date().toISOString(),
  };
  items[index] = updated;
  try {
    write(MOCKUPS_KEY, items);
  } catch (err) {
    // The preview is the most expendable data: retry without it (also frees this mockup's old preview).
    if (!(err instanceof StorageQuotaError) || updated.previewDataUrl === null) throw err;
    items[index] = { ...updated, previewDataUrl: null };
    write(MOCKUPS_KEY, items);
    return items[index];
  }
  return updated;
}

export function deleteMockup(id: string): void {
  write(
    MOCKUPS_KEY,
    read<LocalMockup>(MOCKUPS_KEY).filter((m) => m.id !== id)
  );
}

// ─── Brands ──────────────────────────────────────────────────────────────────

export function listBrands(): LocalBrand[] {
  return read<LocalBrand>(BRANDS_KEY).sort(byNewest);
}

export function createBrand(input: {
  name: string;
  description?: string | null;
  colors?: { name: string; hex: string }[];
  logoDataUrl?: string | null;
}): LocalBrand {
  const brand: LocalBrand = {
    id: newId(),
    name: input.name,
    description: input.description ?? null,
    colors: input.colors ?? [],
    logoDataUrl: input.logoDataUrl ?? null,
    createdAt: new Date().toISOString(),
  };
  write(BRANDS_KEY, [brand, ...read<LocalBrand>(BRANDS_KEY)]);
  return brand;
}

export function updateBrand(
  id: string,
  patch: Partial<Omit<LocalBrand, "id" | "createdAt">>
): LocalBrand | null {
  const items = read<LocalBrand>(BRANDS_KEY);
  const index = items.findIndex((b) => b.id === id);
  if (index === -1) return null;
  const updated: LocalBrand = { ...items[index], ...patch, id: items[index].id, createdAt: items[index].createdAt };
  items[index] = updated;
  write(BRANDS_KEY, items);
  return updated;
}

export function deleteBrand(id: string): void {
  write(
    BRANDS_KEY,
    read<LocalBrand>(BRANDS_KEY).filter((b) => b.id !== id)
  );
}
