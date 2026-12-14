import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, PageHeader, Skeleton, buttonClass } from "@/components/ui";
import { EXPIRY_CHOICES, planFor } from "@/lib/plans";
import { requireUser } from "@/server/auth/session";
import { listFiles } from "@/server/files";
import { mailConfigured } from "@/server/mail";
import { TransferForm } from "./transfer-form";

export const metadata: Metadata = { title: "Nieuwe verzending" };

export default function NewTransferPage({ searchParams }: PageProps<"/transfers/new">) {
  return (
    <>
      <PageHeader
        title="Nieuwe verzending"
        description="Kies wat je wilt delen. Je krijgt een link die je zelf kunt doorsturen, of Satchel mailt hem voor je."
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <NewTransfer searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function NewTransfer({ searchParams }: Pick<PageProps<"/transfers/new">, "searchParams">) {
  const user = await requireUser();
  const requested = (await searchParams).files;
  const preselected = typeof requested === "string" ? requested.split(",") : [];
  const files = listFiles(user.id);
  const plan = planFor(user.plan);

  if (files.length === 0) {
    return (
      <Card className="flex flex-col items-center px-6 py-16 text-center">
        <p className="font-display text-xl font-semibold">Je hebt nog geen bestanden</p>
        <p className="mt-1 max-w-sm text-sm text-muted">Upload eerst iets om te kunnen versturen.</p>
        <Link href="/files" className={buttonClass("primary", "md", "mt-6")}>
          Naar bestanden
        </Link>
      </Card>
    );
  }

  return (
    <TransferForm
      files={files.map((file) => ({ id: file.id, name: file.name, ext: file.ext, size: file.size }))}
      preselected={preselected}
      expiryChoices={EXPIRY_CHOICES.filter((days) => days <= plan.maxTransferDays)}
      mailConfigured={mailConfigured}
    />
  );
}
