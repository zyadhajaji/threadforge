"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Main content area of the dashboard shell. Regular pages get the standard
 * `max-w-7xl mx-auto p-6` container; the editor gets the full viewport width.
 */
export function DashboardMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const fullBleed = pathname.startsWith("/dashboard/editor");

  return (
    <main className={cn("min-w-0 flex-1", !fullBleed && "overflow-auto")}>
      {fullBleed ? children : <div className="mx-auto max-w-7xl p-6">{children}</div>}
    </main>
  );
}
