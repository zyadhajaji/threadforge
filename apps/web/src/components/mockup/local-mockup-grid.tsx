"use client";

import { useEffect, useState } from "react";
import { MockupCard } from "@/components/mockup/mockup-card";
import { NewMockupDialog } from "@/components/mockup/new-mockup-dialog";
import { deleteMockup, listMockups, type LocalMockup } from "@/lib/local-store";
import { getTemplate } from "@/lib/templates";

/** Demo-mode mockup list, backed by localStorage. */
export function LocalMockupGrid() {
  const [mockups, setMockups] = useState<LocalMockup[] | null>(null);

  useEffect(() => {
    setMockups(listMockups());
    // Keep in sync if another tab edits mockups.
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key.startsWith("threadforge:")) setMockups(listMockups());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function handleDelete(id: string) {
    const target = mockups?.find((m) => m.id === id);
    if (!window.confirm(`Delete "${target?.name ?? "this mockup"}"? This can't be undone.`)) return;
    deleteMockup(id);
    setMockups(listMockups());
  }

  const count = mockups?.length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mockups</h1>
          <p className="text-sm text-muted-foreground">
            {mockups === null ? "Loading…" : `${count} mockup${count !== 1 ? "s" : ""}`}
          </p>
        </div>
        <NewMockupDialog />
      </div>

      {mockups === null ? null : count === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed py-20 text-center">
          <p className="text-base font-medium">No mockups yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Create your first mockup to get started.</p>
          <div className="mt-4">
            <NewMockupDialog />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {mockups.map((m) => {
            const tpl = getTemplate(m.templateSlug);
            return (
              <MockupCard
                key={m.id}
                onDelete={handleDelete}
                mockup={{
                  id: m.id,
                  name: m.name,
                  templateName: tpl?.name ?? m.templateSlug,
                  previewUrl: m.previewDataUrl,
                  templateImageUrl: tpl?.imageUrl ?? null,
                  garmentColor: m.garmentColor,
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
