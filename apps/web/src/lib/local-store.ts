/**
 * Browser-only persistence for demo mode. Everything is stored in localStorage
 * under the `threadforge:` prefix. All functions are safe to import on the server:
 * reads return empty results and writes are no-ops when `window` is undefined.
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

function isBrowser() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function read<T>(key: string): T[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function write<T>(key: string, items: T[]) {
  if (!isBrowser()) return;
  // May throw QuotaExceededError (e.g. large preview data URLs); let callers see it.
  window.localStorage.setItem(key, JSON.stringify(items));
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
  write(MOCKUPS_KEY, items);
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
