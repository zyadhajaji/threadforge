import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { IS_DEMO } from "@/lib/demo";
import { MockupCard } from "@/components/mockup/mockup-card";
import { LocalMockupGrid } from "@/components/mockup/local-mockup-grid";
import { NewMockupDialog } from "@/components/mockup/new-mockup-dialog";

export const metadata = { title: "Mockups" };

export default async function MockupsPage() {
  // Demo mode: no Clerk, no database — mockups live in localStorage.
  if (IS_DEMO) return <LocalMockupGrid />;

  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const user = await db.user.findUnique({
    where: { clerkId: userId },
    include: {
      mockups: {
        include: { template: true },
        orderBy: { updatedAt: "desc" },
      },
    },
  });

  if (!user) redirect("/sign-in");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mockups</h1>
          <p className="text-sm text-muted-foreground">
            {user.mockups.length} mockup{user.mockups.length !== 1 ? "s" : ""}
          </p>
        </div>
        <NewMockupDialog />
      </div>

      {user.mockups.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed py-20 text-center">
          <p className="text-base font-medium">No mockups yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Create your first mockup to get started.</p>
          <div className="mt-4">
            <NewMockupDialog />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {user.mockups.map((mockup) => (
            <MockupCard
              key={mockup.id}
              mockup={{
                id: mockup.id,
                name: mockup.name,
                templateName: mockup.template.name,
                previewUrl: mockup.previewUrl,
                templateImageUrl: mockup.template.thumbUrl || mockup.template.imageUrl,
                garmentColor: mockup.garmentColor,
                status: mockup.status,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
