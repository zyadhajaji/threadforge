"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Loader2, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MockupEditor, type EditorSavePayload } from "@/components/editor/mockup-editor";
import { GARMENT_COLORS } from "@/lib/templates";
import { getMockupSource, type LoadResult } from "./mockup-source";

const BACK_HREF = "/dashboard/mockups";

function StateCard({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="flex w-full max-w-md flex-col items-center rounded-xl border-2 border-dashed px-6 py-20 text-center">
        {icon}
        <h1 className="mt-4 text-lg font-semibold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{body}</p>
        <Button asChild variant="outline" className="mt-6">
          <Link href={BACK_HREF}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to mockups
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function EditorClient({ id }: { id: string }) {
  const source = useMemo(() => getMockupSource(), []);
  const [result, setResult] = useState<LoadResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    source
      .load(id)
      .then((r) => !cancelled && setResult(r))
      .catch((err: unknown) => {
        if (!cancelled) setResult({ status: "error", message: err instanceof Error ? err.message : "Could not load mockup" });
      });
    return () => {
      cancelled = true;
    };
  }, [id, source]);

  const onSave = useCallback((payload: EditorSavePayload) => source.save(id, payload), [id, source]);
  const onUploadImage = useCallback((file: File) => source.uploadImage(file), [source]);

  if (!result) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading mockup…
      </div>
    );
  }

  if (result.status === "not-found") {
    return (
      <StateCard
        icon={<SearchX className="h-8 w-8 text-muted-foreground" />}
        title="Mockup not found"
        body="It may have been deleted, or it was created in a different browser."
      />
    );
  }

  if (result.status === "error") {
    return (
      <StateCard
        icon={<AlertCircle className="h-8 w-8 text-destructive" />}
        title="Couldn't open this mockup"
        body={result.message}
      />
    );
  }

  return (
    <MockupEditor
      key={result.data.mockup.id}
      mockup={result.data.mockup}
      template={result.data.template}
      colors={GARMENT_COLORS}
      backHref={BACK_HREF}
      onSave={onSave}
      onUploadImage={onUploadImage}
    />
  );
}
