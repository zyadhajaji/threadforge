import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { IS_DEMO } from "@/lib/demo";
import { demoModeResponse, getCurrentDbUser, notFound, unauthorized } from "@/lib/api";
import { updateMockupSchema } from "@/lib/validations";

type Params = { params: { id: string } };

function serialize(mockup: Prisma.MockupGetPayload<{ include: { template: true } }>) {
  return {
    id: mockup.id,
    name: mockup.name,
    garmentColor: mockup.garmentColor,
    canvasJson: mockup.canvasJson,
    previewUrl: mockup.previewUrl,
    status: mockup.status,
    brandId: mockup.brandId,
    updatedAt: mockup.updatedAt,
    template: { slug: mockup.template.slug },
  };
}

export async function GET(_req: Request, { params }: Params) {
  if (IS_DEMO) return demoModeResponse();

  const { userId, user } = await getCurrentDbUser();
  if (!userId) return unauthorized();
  if (!user) return notFound("User not found");

  const mockup = await db.mockup.findFirst({
    where: { id: params.id, userId: user.id },
    include: { template: true },
  });
  if (!mockup) return notFound("Mockup not found");

  return NextResponse.json({ success: true, data: serialize(mockup) });
}

export async function PATCH(req: Request, { params }: Params) {
  if (IS_DEMO) return demoModeResponse();

  const { userId, user } = await getCurrentDbUser();
  if (!userId) return unauthorized();
  if (!user) return notFound("User not found");

  const body: unknown = await req.json().catch(() => null);
  const parsed = updateMockupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.flatten() }, { status: 422 });
  }

  const existing = await db.mockup.findFirst({ where: { id: params.id, userId: user.id }, select: { id: true } });
  if (!existing) return notFound("Mockup not found");

  const { canvasJson, brandId, ...rest } = parsed.data;
  if (brandId) {
    const brand = await db.brand.findFirst({ where: { id: brandId, userId: user.id }, select: { id: true } });
    if (!brand) return notFound("Brand not found");
  }

  const mockup = await db.mockup.update({
    where: { id: existing.id },
    data: {
      ...rest,
      ...(brandId !== undefined && { brandId }),
      ...(canvasJson !== undefined && { canvasJson: canvasJson as Prisma.InputJsonValue }),
    },
    include: { template: true },
  });

  return NextResponse.json({ success: true, data: serialize(mockup) });
}

export async function DELETE(_req: Request, { params }: Params) {
  if (IS_DEMO) return demoModeResponse();

  const { userId, user } = await getCurrentDbUser();
  if (!userId) return unauthorized();
  if (!user) return notFound("User not found");

  const { count } = await db.mockup.deleteMany({ where: { id: params.id, userId: user.id } });
  if (count === 0) return notFound("Mockup not found");

  return NextResponse.json({ success: true, data: { id: params.id } });
}
