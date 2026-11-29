import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { Palette } from "lucide-react";
import { db } from "@/lib/db";
import { IS_DEMO } from "@/lib/demo";
import { BrandCard, type BrandView } from "@/components/brand/brand-card";
import { BrandsManager } from "@/components/brand/brands-manager";
import type { BrandColor } from "@/types";

export const metadata = { title: "Brands" };

export default async function BrandsPage() {
  if (IS_DEMO) return <BrandsManager />;

  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const user = await db.user.findUnique({ where: { clerkId: userId } });
  const brands = user
    ? await db.brand.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } })
    : [];

  const views: BrandView[] = brands.map((b) => ({
    id: b.id,
    name: b.name,
    description: b.description,
    colors: (b.colors as BrandColor[] | null) ?? [],
    logoUrl: b.logoUrl,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Brands</h1>
        <p className="text-sm text-muted-foreground">
          Logos and color palettes for each label you design for.
        </p>
      </div>
      {views.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border-2 border-dashed py-20 text-center">
          <Palette className="mb-3 h-8 w-8 text-muted-foreground" />
          <h2 className="text-base font-medium">No brands yet</h2>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {views.map((b) => (
            <BrandCard key={b.id} brand={b} />
          ))}
        </div>
      )}
    </div>
  );
}
