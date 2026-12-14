import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/ui";
import { requireUser } from "@/server/auth/session";
import { filesOverview } from "@/server/overview";
import { FilesView } from "./files-view";

export const metadata: Metadata = { title: "Bestanden" };

export default function FilesPage() {
  return (
    <>
      <PageHeader
        title="Bestanden"
        description="Upload een bestand, zet het om naar het formaat dat je nodig hebt en stuur het door."
      />
      <Suspense fallback={<FilesSkeleton />}>
        <Files />
      </Suspense>
    </>
  );
}

async function Files() {
  const user = await requireUser();
  return <FilesView initial={await filesOverview(user)} />;
}

function FilesSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Bestanden laden">
      <Skeleton className="h-40 rounded-2xl" />
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}
