import { auth } from "@clerk/nextjs/server";
import { UserButton } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Layers } from "lucide-react";
import { IS_DEMO } from "@/lib/demo";
import { SidebarNav } from "@/components/shared/sidebar-nav";
import { DashboardMain } from "@/components/shared/dashboard-main";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!IS_DEMO) {
    const { userId } = await auth();
    if (!userId) redirect("/sign-in");
  }

  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <aside className="sticky top-0 flex h-screen w-56 shrink-0 flex-col border-r bg-card">
        <Link href="/" className="flex h-14 items-center gap-2 border-b px-4">
          <Layers className="h-5 w-5" />
          <span className="font-semibold tracking-tight">ThreadForge</span>
        </Link>
        <SidebarNav />
        <div className="border-t p-3">
          {IS_DEMO ? (
            <span className="inline-flex rounded-lg border bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
              Demo mode — data stays in your browser
            </span>
          ) : (
            <UserButton afterSignOutUrl="/" />
          )}
        </div>
      </aside>

      {/* Main */}
      <DashboardMain>{children}</DashboardMain>
    </div>
  );
}
