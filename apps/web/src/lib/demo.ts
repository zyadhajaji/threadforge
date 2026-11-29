/**
 * Demo mode: the app runs with zero accounts or env vars.
 * No Clerk, no database — data lives in the browser (see `local-store.ts`).
 *
 * Enabled when NEXT_PUBLIC_DEMO_MODE=true, or when no Clerk publishable key is set.
 * Both vars are NEXT_PUBLIC_, so this is inlined at build time and works on server and client.
 */
export const IS_DEMO: boolean =
  process.env.NEXT_PUBLIC_DEMO_MODE === "true" || !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

export const DEMO_API_ERROR = "Demo mode: data is stored in your browser";
