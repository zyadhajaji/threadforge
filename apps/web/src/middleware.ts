import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { IS_DEMO } from "@/lib/demo";

// Pages/APIs that require a signed-in user (non-demo only).
// Webhooks and the public template list stay open.
const isProtectedRoute = createRouteMatcher([
  "/dashboard(.*)",
  "/api/mockups(.*)",
  "/api/brands(.*)",
  "/api/upload(.*)",
]);

// In demo mode Clerk is never initialised: no keys exist and nothing is protected.
export default IS_DEMO
  ? () => NextResponse.next()
  : clerkMiddleware((auth, req) => {
      if (isProtectedRoute(req)) auth().protect();
    });

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
