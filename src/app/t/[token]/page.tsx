import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense, type ReactNode } from "react";
import { Ban, Clock, Download, FileQuestion, Lock } from "lucide-react";
import { unlockTransferAction } from "@/app/actions/transfers";
import { FileBadge } from "@/components/file-badge";
import { Logo } from "@/components/logo";
import { Skeleton, buttonClass } from "@/components/ui";
import { formatBytes, formatLongDate, pluralize } from "@/lib/format";
import { findByToken, getTransferFiles, isUnlocked, transferState } from "@/server/transfers";
import { UnlockForm } from "./unlock-form";

export const metadata: Metadata = {
  title: "Bestanden voor jou",
  // Deellinks horen niet in zoekmachines thuis.
  robots: { index: false, follow: false },
};

export default function PublicTransferPage({ params }: PageProps<"/t/[token]">) {
  return (
    <div className="bg-grid flex flex-1 flex-col items-center px-5 py-12">
      <div className="mb-8">
        <Logo />
      </div>
      <div className="w-full max-w-xl">
        <Suspense fallback={<Skeleton className="h-80 rounded-3xl" />}>
          <TransferContent params={params} />
        </Suspense>
      </div>
      <p className="mt-8 text-[13px] text-faint">
        Verstuurd met Satchel. Open alleen bestanden van afzenders die je vertrouwt.
      </p>
    </div>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="animate-rise rounded-3xl border border-line bg-surface p-7 shadow-card sm:p-9">
      {children}
    </div>
  );
}

function Notice({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <Panel>
      <div className="flex flex-col items-center py-6 text-center">
        <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-paper-deep text-muted">
          {icon}
        </span>
        <h1 className="font-display text-2xl font-semibold">{title}</h1>
        <p className="mt-2 max-w-sm text-[15px] text-muted">{text}</p>
      </div>
    </Panel>
  );
}

async function TransferContent({ params }: Pick<PageProps<"/t/[token]">, "params">) {
  const { token } = await params;
  // Of een link nog geldig is, hangt af van de database en de klok: altijd pas bij het verzoek bepalen.
  await io();
  const found = findByToken(token);

  if (!found) {
    return (
      <Notice
        icon={<FileQuestion className="size-7" aria-hidden="true" />}
        title="Deze link bestaat niet"
        text="Controleer of je de volledige link hebt gekopieerd, of vraag de afzender om een nieuwe."
      />
    );
  }

  const { transfer, senderName } = found;
  const state = transferState(transfer);
  if (state === "revoked") {
    return (
      <Notice
        icon={<Ban className="size-7" aria-hidden="true" />}
        title="Deze verzending is ingetrokken"
        text="De afzender heeft de link stopgezet. Neem contact op met de afzender als je de bestanden nog nodig hebt."
      />
    );
  }
  if (state === "expired") {
    return (
      <Notice
        icon={<Clock className="size-7" aria-hidden="true" />}
        title="Deze verzending is verlopen"
        text="De link was geldig tot een vaste datum. Vraag de afzender om de bestanden opnieuw te sturen."
      />
    );
  }

  if (!(await isUnlocked(transfer))) {
    return (
      <Panel>
        <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
          <Lock className="size-5" aria-hidden="true" />
        </span>
        <h1 className="font-display text-2xl font-semibold">Beveiligde verzending</h1>
        <p className="mt-1.5 mb-6 text-[15px] text-muted">
          {senderName} heeft deze bestanden met een wachtwoord beveiligd.
        </p>
        <UnlockForm action={unlockTransferAction.bind(null, transfer.token)} />
      </Panel>
    );
  }

  const files = getTransferFiles(transfer.id);
  const base = `/t/${transfer.token}/download`;
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);

  return (
    <Panel>
      <p className="text-[15px] text-muted">
        <strong className="font-medium text-ink">{senderName}</strong> heeft je{" "}
        {pluralize(files.length, "bestand", "bestanden")} gestuurd
      </p>
      <h1 className="font-display mt-1 text-[1.75rem] leading-tight font-semibold break-words">
        {transfer.title}
      </h1>
      {transfer.message && (
        <p className="mt-5 rounded-r-xl border-l-[3px] border-accent bg-paper/80 px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap text-ink">
          {transfer.message}
        </p>
      )}

      {files.length === 0 ? (
        <p className="mt-6 text-sm text-muted">De afzender heeft de bestanden uit deze verzending verwijderd.</p>
      ) : (
        <>
          <ul className="mt-6 overflow-hidden rounded-2xl border border-line">
            {files.map((file) => (
              <li key={file.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
                <FileBadge ext={file.ext} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink" title={file.name}>
                  {file.name}
                </span>
                <span className="shrink-0 text-[13px] tabular-nums text-muted">{formatBytes(file.size)}</span>
                <a
                  href={`${base}/${file.id}`}
                  aria-label={`${file.name} downloaden`}
                  className={buttonClass("ghost", "sm", "w-8 px-0")}
                >
                  <Download className="size-4" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
          <a
            href={files.length === 1 ? `${base}/${files[0].id}` : base}
            className={buttonClass("accent", "lg", "mt-5 w-full")}
          >
            <Download className="size-4" aria-hidden="true" />
            {files.length === 1 ? "Downloaden" : `Alles downloaden (${formatBytes(totalSize)})`}
          </a>
        </>
      )}
      <p className="mt-5 text-center text-[13px] text-muted">
        Beschikbaar tot en met {formatLongDate(transfer.expires_at)}
      </p>
    </Panel>
  );
}
