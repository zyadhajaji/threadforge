import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { uploadDesign } from "@/lib/cloudinary";
import { IS_DEMO } from "@/lib/demo";
import { demoModeResponse, unauthorized } from "@/lib/api";
import { uploadSchema } from "@/lib/validations";

export async function POST(req: Request) {
  if (IS_DEMO) return demoModeResponse();

  const { userId } = await auth();
  if (!userId) return unauthorized();

  const body: unknown = await req.json().catch(() => null);
  const parsed = uploadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.flatten() }, { status: 422 });
  }

  try {
    const result = await uploadDesign(parsed.data.base64, parsed.data.folder);
    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (err) {
    console.error("[upload] Cloudinary upload failed", err);
    return NextResponse.json({ success: false, error: "Upload failed — please try again" }, { status: 502 });
  }
}
