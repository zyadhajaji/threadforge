import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { IS_DEMO } from "@/lib/demo";
import { demoModeResponse, getCurrentDbUser, notFound, unauthorized } from "@/lib/api";
import { createMockupSchema } from "@/lib/validations";

export async function GET() {
  if (IS_DEMO) return demoModeResponse();

  const { userId, user } = await getCurrentDbUser();
  if (!userId) return unauthorized();
  if (!user) return notFound("User not found");

  const mockups = await db.mockup.findMany({
    where: { userId: user.id },
    include: { template: true, brand: true },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ success: true, data: mockups });
}

export async function POST(req: Request) {
  if (IS_DEMO) return demoModeResponse();

  const { userId, user } = await getCurrentDbUser();
  if (!userId) return unauthorized();
  if (!user) return notFound("User not found");

  const body: unknown = await req.json().catch(() => null);
  const parsed = createMockupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.flatten() }, { status: 422 });
  }

  const { templateId, templateSlug, canvasJson, ...rest } = parsed.data;
  const template = await db.template.findFirst({
    where: templateId ? { id: templateId } : { slug: templateSlug },
    select: { id: true },
  });
  if (!template) return notFound("Template not found");

  if (rest.brandId) {
    const brand = await db.brand.findFirst({ where: { id: rest.brandId, userId: user.id } });
    if (!brand) return notFound("Brand not found");
  }

  const mockup = await db.mockup.create({
    data: {
      ...rest,
      canvasJson: canvasJson as Prisma.InputJsonValue,
      templateId: template.id,
      userId: user.id,
    },
    include: { template: true },
  });

  return NextResponse.json({ success: true, data: mockup }, { status: 201 });
}
