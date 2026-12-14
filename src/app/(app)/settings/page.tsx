import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Card, PageHeader, Skeleton } from "@/components/ui";
import { formatBytes } from "@/lib/format";
import { planFor } from "@/lib/plans";
import { requireUser } from "@/server/auth/session";
import { DeleteAccountForm, PasswordForm, ProfileForm } from "./settings-forms";

export const metadata: Metadata = { title: "Account" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Account" description="Je gegevens, je wachtwoord en je abonnement." />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  const user = await requireUser();
  const plan = planFor(user.plan);
  const limits = [
    ["Opslag", formatBytes(plan.storageBytes)],
    ["Grootste bestand", formatBytes(plan.maxFileBytes)],
    ["Conversies per maand", String(plan.conversionsPerMonth)],
    ["Geldigheid van een verzending", `tot ${plan.maxTransferDays} dagen`],
    ["E-mailontvangers per dag", String(plan.recipientsPerDay)],
  ];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-6">
        <Card className="p-6">
          <h2 className="font-display mb-5 text-xl font-semibold">Profiel</h2>
          <ProfileForm name={user.name} email={user.email} />
        </Card>
        <Card className="p-6">
          <h2 className="font-display mb-5 text-xl font-semibold">Wachtwoord wijzigen</h2>
          <PasswordForm />
        </Card>
        <Card className="border-danger/25 p-6">
          <h2 className="font-display text-xl font-semibold">Account verwijderen</h2>
          <p className="mt-1.5 mb-5 text-sm text-muted">
            Hiermee verdwijnen al je bestanden en verzendingen definitief. Deellinks werken daarna niet meer.
          </p>
          <DeleteAccountForm />
        </Card>
      </div>

      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">Abonnement</h2>
          <Badge tone="accent">{plan.label}</Badge>
        </div>
        <dl className="space-y-3 text-sm">
          {limits.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
