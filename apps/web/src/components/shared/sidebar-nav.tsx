"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Folder, Image as ImageIcon, Palette, Settings, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: LucideIcon; soon?: boolean };

const NAV: NavItem[] = [
  { href: "/dashboard/mockups", label: "Mockups", icon: ImageIcon },
  { href: "/dashboard/brands", label: "Brands", icon: Palette },
  { href: "/dashboard/collections", label: "Collections", icon: Folder, soon: true },
  { href: "/dashboard/settings", label: "Settings", icon: Settings, soon: true },
];

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="flex-1 space-y-1 p-2">
      {NAV.map(({ href, label, icon: Icon, soon }) => {
        if (soon) {
          return (
            <span
              key={href}
              aria-disabled="true"
              className="flex cursor-not-allowed items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground/60"
            >
              <Icon className="h-5 w-5" />
              {label}
              <span className="ml-auto rounded-full border px-2 py-0.5 text-xs font-medium">Soon</span>
            </span>
          );
        }

        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon className="h-5 w-5" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
