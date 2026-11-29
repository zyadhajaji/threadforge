import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { DEMO_API_ERROR } from "@/lib/demo";

/** 503 returned by every API route in demo mode (no database, no auth). */
export function demoModeResponse() {
  return NextResponse.json({ success: false, error: DEMO_API_ERROR }, { status: 503 });
}

export function unauthorized() {
  return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
}

export function notFound(what = "Not found") {
  return NextResponse.json({ success: false, error: what }, { status: 404 });
}

/**
 * Resolves the signed-in Clerk user to the `User` row (non-demo only).
 * Returns null when signed out or when the user has no DB row yet.
 */
export async function getCurrentDbUser() {
  const { userId } = await auth();
  if (!userId) return { userId: null, user: null } as const;
  const user = await db.user.findUnique({ where: { clerkId: userId } });
  return { userId, user } as const;
}
