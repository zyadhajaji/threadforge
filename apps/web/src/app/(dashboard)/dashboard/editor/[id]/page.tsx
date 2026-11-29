import type { Metadata } from "next";
import { EditorClient } from "./editor-client";

export const metadata: Metadata = { title: "Editor" };

export default function EditorPage({ params }: { params: { id: string } }) {
  return (
    <div className="h-screen">
      <EditorClient id={params.id} />
    </div>
  );
}
