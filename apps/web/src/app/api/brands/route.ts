import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { IS_DEMO } from "@/lib/demo";
import { demoModeResponse, getCurrentDbUser, notFound, unauthorized } from "@/lib/api";
import { createBrandSchema } from "@/lib/validations";
import { slugify } from "@/lib/utils";

export async function GET() {
  if (IS_DEMO) return demoModeResponse();

  const { userId, user } = await getCurrentDbUser();
  if (!userId) return unauthorized();
  if (!user) return notFound("User not found");

  const brands = await db.brand.findMany({
    where: { userId: user.id },
    include: { _count: { select: { mockups: true } } },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ success: true, data: brands });
}

export async function POST(req: Request) {
  if (IS_DEMO) return demoModeResponse();

  const { userId, user } = await getCurrentDbUser();
  if (!userId) return unauthorized();
  if (!user) return notFound("User not found");

  const body: unknown = await req.json().catch(() => null);
  const parsed = createBrandSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.flatten() }, { status: 422 });
  }

  const slug = slugify(parsed.data.name);

  const existing = await db.brand.findFirst({ where: { userId: user.id, slug }, select: { id: true } });
  if (existing) {
    return NextResponse.json(
      { success: false, error: "You already have a brand with this name" },
      { status: 409 }
    );
  }

  const brand = await db.brand.create({
    data: { ...parsed.data, userId: user.id, slug },
  });

  return NextResponse.json({ success: true, data: brand }, { status: 201 });
}
