"use client";

import Image from "next/image";
import Link from "next/link";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { GarmentPreview } from "@/components/mockup/garment-preview";

/** Display shape shared by DB-backed and local (demo) mockups. */
export type MockupCardData = {
  id: string;
  name: string;
  /** Template name shown under the mockup name. */
  templateName: string;
  /** Rendered preview (Cloudinary URL or data URL). */
  previewUrl: string | null;
  /** Blank template image used when there is no rendered preview yet. */
  templateImageUrl?: string | null;
  garmentColor?: string;
  status?: "DRAFT" | "PUBLISHED" | "ARCHIVED";
};

interface MockupCardProps {
  mockup: MockupCardData;
  onDelete?: (id: string) => void;
}

export function MockupCard({ mockup, onDelete }: MockupCardProps) {
  const href = `/dashboard/editor/${mockup.id}`;

  return (
    <div className="group relative overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md">
      <Link href={href} className="relative block aspect-[5/6] overflow-hidden bg-muted">
        {mockup.previewUrl ? (
          <Image
            src={mockup.previewUrl}
            alt={mockup.name}
            fill
            unoptimized={mockup.previewUrl.startsWith("data:")}
            sizes="(min-width: 1280px) 20vw, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-contain transition-transform group-hover:scale-105"
          />
        ) : mockup.templateImageUrl ? (
          <GarmentPreview
            imageUrl={mockup.templateImageUrl}
            color={mockup.garmentColor}
            alt={mockup.templateName}
            className="p-4 transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            No preview
          </div>
        )}
      </Link>

      <div className="flex items-start justify-between gap-2 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{mockup.name}</p>
          <p className="truncate text-xs text-muted-foreground">{mockup.templateName}</p>
        </div>

        <div className="flex items-center gap-1">
          {mockup.status && (
            <Badge
              variant={mockup.status === "PUBLISHED" ? "default" : "secondary"}
              className="shrink-0 px-2 py-0.5 text-xs font-medium"
            >
              {mockup.status.toLowerCase()}
            </Badge>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${mockup.name}`}>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={href}>
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit
                </Link>
              </DropdownMenuItem>
              {onDelete && (
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={() => onDelete(mockup.id)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
