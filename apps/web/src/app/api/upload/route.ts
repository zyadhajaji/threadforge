import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { uploadDesign } from "@/lib/cloudinary";
import { IS_DEMO } from "@/lib/demo";
import { demoModeResponse, unauthorized } from "@/lib/api";

export async function POST(req: Request) {
  if (IS_DEMO) return demoModeResponse();

  const { userId } = await auth();
  if (!userId) return unauthorized();

  const body = (await req.json().catch(() => null)) as { base64?: string; folder?: string } | null;
  const base64 = body?.base64;

  if (!base64) {
    return NextResponse.json({ success: false, error: "No file provided" }, { status: 400 });
  }

  const result = await uploadDesign(base64, body?.folder ?? "designs");

  return NextResponse.json({ success: true, data: result });
}
