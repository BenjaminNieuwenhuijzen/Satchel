import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, CircleCheck, Lock } from "lucide-react";
import { deleteTransferAction, revokeTransferAction } from "@/app/actions/transfers";
import { CopyButton } from "@/components/copy-button";
import { FileBadge } from "@/components/file-badge";
import { SubmitButton } from "@/components/submit-button";
import { TransferStatus } from "@/components/transfer-status";
import { Alert, Badge, Card, Skeleton } from "@/components/ui";
import { formatBytes, formatDateTime, formatLongDate, pluralize } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { requestOrigin } from "@/server/http";
import { mailConfigured } from "@/server/mail";
import {
  getRecipients,
  getTransfer,
  getTransferFiles,
  shareUrl,
  transferState,
  type RecipientStatus,
} from "@/server/transfers";

export const metadata: Metadata = { title: "Verzending" };

const RECIPIENT_LABELS: Record<RecipientStatus, { tone: "ok" | "warn" | "danger" | "neutral"; text: string }> = {
  sent: { tone: "ok", text: "Verstuurd" },
  logged: { tone: "warn", text: "Niet bezorgd" },
  failed: { tone: "danger", text: "Mislukt" },
  pending: { tone: "neutral", text: "In behandeling" },
};

export default function TransferPage(props: PageProps<"/transfers/[id]">) {
  return (
    <>
      <Link
        href="/transfers"
        className="mb-6 inline-flex items-center gap-1.5 rounded text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Alle verzendingen
      </Link>
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Transfer {...props} />
      </Suspense>
    </>
  );
}

async function Transfer({ params, searchParams }: PageProps<"/transfers/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const transfer = getTransfer(user.id, id);
  if (!transfer) notFound();

  const justCreated = (await searchParams).nieuw === "1";
  const state = transferState(transfer);
  const files = getTransferFiles(transfer.id);
  const recipients = getRecipients(transfer.id);
  const url = shareUrl(transfer.token, requestOrigin(await headers()));
  const undelivered = recipients.some((recipient) => recipient.status === "logged");

  return (
    <div className="space-y-6">
      {justCreated && state === "active" && (
        <Alert tone="ok">
          <span className="flex items-center gap-2 font-medium">
            <CircleCheck className="size-4" aria-hidden="true" />
            Je verzending staat klaar.
          </span>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-[2rem] leading-tight font-semibold break-words text-ink">
          {transfer.title}
        </h1>
        <TransferStatus state={state} />
        {transfer.password_hash && (
          <Badge>
            <Lock className="size-3" aria-hidden="true" />
            Wachtwoord
          </Badge>
        )}
      </div>

      {state === "active" && (
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-medium text-ink">Deellink</h2>
          <div className="flex flex-wrap items-center gap-3">
            <code className="min-w-0 flex-1 basis-64 truncate rounded-xl border border-line bg-paper/70 px-3.5 py-2.5 font-mono text-[13px] text-ink-soft">
              {url}
            </code>
            <CopyButton value={url} />
          </div>
          <p className="mt-3 text-[13px] text-muted">
            Iedereen met deze link kan de bestanden downloaden
            {transfer.password_hash ? ", na het invoeren van het wachtwoord" : ""}, tot en met{" "}
            {formatLongDate(transfer.expires_at)}.
          </p>
        </Card>
      )}

      {undelivered && !mailConfigured && (
        <Alert tone="warn">
          Op deze server is nog geen e-mail ingesteld, dus de ontvangers hebben geen bericht gekregen. Stuur
          de deellink zelf door.
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <Card className="overflow-hidden">
          <h2 className="border-b border-line px-5 py-3.5 text-sm font-medium text-ink">
            {pluralize(files.length, "bestand", "bestanden")}
          </h2>
          {files.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">
              De bestanden van deze verzending zijn verwijderd.
            </p>
          ) : (
            <ul>
              {files.map((file) => (
                <li key={file.id} className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0">
                  <FileBadge ext={file.ext} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{file.name}</span>
                  <span className="shrink-0 text-[13px] tabular-nums text-muted">{formatBytes(file.size)}</span>
                </li>
              ))}
            </ul>
          )}
          {transfer.message && (
            <div className="border-t border-line px-5 py-4">
              <h3 className="mb-1.5 text-[13px] font-medium text-muted">Bericht</h3>
              <p className="text-sm whitespace-pre-wrap text-ink">{transfer.message}</p>
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Downloads</dt>
                <dd className="font-medium tabular-nums">{transfer.download_count}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Laatste download</dt>
                <dd className="text-right font-medium">
                  {transfer.last_download_at ? formatDateTime(transfer.last_download_at) : "Nog niet"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Aangemaakt</dt>
                <dd className="text-right font-medium">{formatDateTime(transfer.created_at)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">{state === "expired" ? "Verlopen op" : "Geldig tot"}</dt>
                <dd className="text-right font-medium">{formatDateTime(transfer.expires_at)}</dd>
              </div>
            </dl>
          </Card>

          {recipients.length > 0 && (
            <Card className="overflow-hidden">
              <h2 className="border-b border-line px-5 py-3.5 text-sm font-medium text-ink">Ontvangers</h2>
              <ul>
                {recipients.map((recipient) => {
                  const label = RECIPIENT_LABELS[recipient.status];
                  return (
                    <li
                      key={recipient.id}
                      className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 last:border-b-0"
                    >
                      <span className="min-w-0 truncate text-sm text-ink">{recipient.email}</span>
                      <Badge tone={label.tone}>{label.text}</Badge>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}

          <div className="flex flex-wrap gap-2">
            {state === "active" && (
              <form action={revokeTransferAction}>
                <input type="hidden" name="id" value={transfer.id} />
                <SubmitButton variant="danger">Link intrekken</SubmitButton>
              </form>
            )}
            {state !== "active" && (
              <form action={deleteTransferAction}>
                <input type="hidden" name="id" value={transfer.id} />
                <SubmitButton variant="danger">Verzending verwijderen</SubmitButton>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
