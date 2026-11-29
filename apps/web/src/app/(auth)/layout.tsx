import { redirect } from "next/navigation";
import { IS_DEMO } from "@/lib/demo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  // There are no accounts in demo mode — go straight to the app.
  if (IS_DEMO) redirect("/dashboard/mockups");

  return <div className="flex min-h-screen items-center justify-center bg-muted p-6">{children}</div>;
}
