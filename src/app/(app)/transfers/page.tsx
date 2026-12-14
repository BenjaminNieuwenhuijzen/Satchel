import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Lock, Plus, Send } from "lucide-react";
import { TransferStatus } from "@/components/transfer-status";
import { Card, PageHeader, Skeleton, buttonClass } from "@/components/ui";
import { formatBytes, formatDate, formatRemaining, pluralize } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { now } from "@/server/db";
import { listTransfers, transferState } from "@/server/transfers";

export const metadata: Metadata = { title: "Verzendingen" };

export default function TransfersPage() {
  return (
    <>
      <PageHeader
        title="Verzendingen"
        description="Alles wat je hebt gedeeld, met de status van elke link."
        action={
          <Link href="/transfers/new" className={buttonClass("accent")}>
            <Plus className="size-4" aria-hidden="true" />
            Nieuwe verzending
          </Link>
        }
      />
      <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
        <TransferList />
      </Suspense>
    </>
  );
}

async function TransferList() {
  const user = await requireUser();
  const transfers = listTransfers(user.id);
  const time = now();

  if (transfers.length === 0) {
    return (
      <Card className="flex flex-col items-center px-6 py-16 text-center">
        <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-paper-deep text-muted">
          <Send className="size-7" aria-hidden="true" />
        </span>
        <p className="font-display text-xl font-semibold">Nog niets verstuurd</p>
        <p className="mt-1 max-w-sm text-sm text-muted">
          Kies een of meer bestanden en deel ze met een link of per e-mail.
        </p>
        <Link href="/transfers/new" className={buttonClass("primary", "md", "mt-6")}>
          Eerste verzending maken
        </Link>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <ul>
        {transfers.map((transfer) => {
          const state = transferState(transfer);
          return (
            <li key={transfer.id} className="border-b border-line last:border-b-0">
              <Link
                href={`/transfers/${transfer.id}`}
                className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-paper/70"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-medium text-ink">{transfer.title}</span>
                    {transfer.password_hash && (
                      <Lock className="size-3.5 shrink-0 text-muted" aria-label="Beveiligd met wachtwoord" />
                    )}
                  </p>
                  <p className="mt-0.5 flex flex-wrap gap-x-2 text-[13px] text-muted">
                    <span>{pluralize(transfer.file_count, "bestand", "bestanden")}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(transfer.total_size)}</span>
                    {transfer.recipient_count > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{pluralize(transfer.recipient_count, "ontvanger", "ontvangers")}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(transfer.created_at)}</span>
                  </p>
                </div>
                <div className="hidden text-right text-[13px] text-muted sm:block">
                  <p className="tabular-nums">{pluralize(transfer.download_count, "download", "downloads")}</p>
                  {state === "active" && <p>Verloopt {formatRemaining(transfer.expires_at, time)}</p>}
                </div>
                <TransferStatus state={state} />
                <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
