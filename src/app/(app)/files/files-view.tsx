"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRightLeft, Download, FolderOpen, Send, Trash2 } from "lucide-react";
import { FileBadge } from "@/components/file-badge";
import { Modal } from "@/components/modal";
import { Alert, Badge, Button, Card, buttonClass } from "@/components/ui";
import type { FileItem, FilesPayload, Usage } from "@/lib/api-types";
import { cx } from "@/lib/cx";
import { formatBytes, formatDateTime, pluralize } from "@/lib/format";
import { ConversionList } from "./conversion-list";
import { ConvertDialog } from "./convert-dialog";
import { UploadList, UploadZone } from "./upload-zone";
import { useUploads } from "./use-uploads";

const POLL_MS = 1500;

async function readError(response: Response, fallback: string): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return body?.error ?? fallback;
}

export function FilesView({ initial }: { initial: FilesPayload }) {
  const [data, setData] = useState(initial);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [converting, setConverting] = useState<FileItem | null>(null);
  const [deleting, setDeleting] = useState<FileItem[] | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bestanden die tijdens dit bezoek zijn bijgekomen, krijgen kort een markering.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const known = useRef(new Set(initial.files.map((file) => file.id)));
  const router = useRouter();

  const refresh = useCallback(async () => {
    const response = await fetch("/api/files", { cache: "no-store" }).catch(() => null);
    if (!response) return;
    if (response.status === 401) {
      router.replace("/login");
      return;
    }
    if (!response.ok) return;
    const payload = (await response.json()) as FilesPayload;
    const added = payload.files.filter((file) => !known.current.has(file.id)).map((file) => file.id);
    added.forEach((id) => known.current.add(id));
    if (added.length > 0) setFresh((current) => new Set([...current, ...added]));
    setData(payload);
  }, [router]);

  // Bij terugkeer naar de pagina of het tabblad kan er van alles veranderd zijn.
  useEffect(() => {
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const hasActiveConversion = data.conversions.some(
    (conversion) => conversion.status === "queued" || conversion.status === "running",
  );
  useEffect(() => {
    if (!hasActiveConversion) return;
    const timer = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [hasActiveConversion, refresh]);

  const uploads = useUploads(data.usage.maxFileBytes, () => void refresh());

  const fileIds = useMemo(() => new Set(data.files.map((file) => file.id)), [data.files]);
  const selectedFiles = data.files.filter((file) => selected.has(file.id));
  const allSelected = data.files.length > 0 && selectedFiles.length === data.files.length;

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const convert = async (file: FileItem, target: string) => {
    const response = await fetch("/api/conversions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileId: file.id, target }),
    });
    if (!response.ok) throw new Error(await readError(response, "De conversie kon niet worden gestart."));
    await refresh();
  };

  const dismissConversion = async (id: string) => {
    setData((current) => ({
      ...current,
      conversions: current.conversions.filter((conversion) => conversion.id !== id),
    }));
    await fetch(`/api/conversions/${id}`, { method: "DELETE" }).catch(() => null);
  };

  const dismissFinished = async () => {
    setData((current) => ({
      ...current,
      conversions: current.conversions.filter(
        (conversion) => conversion.status === "queued" || conversion.status === "running",
      ),
    }));
    await fetch("/api/conversions", { method: "DELETE" }).catch(() => null);
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setError(null);
    const failed: string[] = [];
    for (const file of deleting) {
      const response = await fetch(`/api/files/${file.id}`, { method: "DELETE" }).catch(() => null);
      if (!response?.ok && response?.status !== 404) failed.push(file.name);
    }
    if (failed.length > 0) setError(`Niet verwijderd: ${failed.join(", ")}`);
    setSelected(new Set());
    setDeleting(null);
    setDeleteBusy(false);
    await refresh();
  };

  const sharedInDeletion = deleting?.filter((file) => file.sharedIn > 0).length ?? 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-[1fr_17rem]">
        <UploadZone maxFileBytes={data.usage.maxFileBytes} onFiles={uploads.add} />
        <UsageCard usage={data.usage} />
      </div>

      <UploadList items={uploads.items} onDismiss={uploads.dismiss} />
      <ConversionList
        conversions={data.conversions}
        existingFileIds={fileIds}
        onDismiss={(id) => void dismissConversion(id)}
        onDismissFinished={() => void dismissFinished()}
      />
      {error && <Alert>{error}</Alert>}

      <Card className="overflow-hidden">
        <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-line px-4 py-2.5">
          <input
            type="checkbox"
            aria-label="Alle bestanden selecteren"
            className="size-4 accent-accent"
            checked={allSelected}
            disabled={data.files.length === 0}
            onChange={() =>
              setSelected(allSelected ? new Set() : new Set(data.files.map((file) => file.id)))
            }
          />
          {selectedFiles.length > 0 ? (
            <>
              <p className="text-sm font-medium text-ink">{selectedFiles.length} geselecteerd</p>
              <div className="ml-auto flex items-center gap-2">
                <Link
                  href={`/transfers/new?files=${selectedFiles.map((file) => file.id).join(",")}`}
                  className={buttonClass("accent", "sm")}
                >
                  <Send className="size-3.5" aria-hidden="true" />
                  Versturen
                </Link>
                <Button variant="danger" size="sm" onClick={() => setDeleting(selectedFiles)}>
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Verwijderen
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">
              {data.files.length === 0
                ? "Nog geen bestanden"
                : pluralize(data.files.length, "bestand", "bestanden")}
            </p>
          )}
        </div>

        {data.files.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-paper-deep text-muted">
              <FolderOpen className="size-7" aria-hidden="true" />
            </span>
            <p className="font-display text-xl font-semibold">Je tas is nog leeg</p>
            <p className="mt-1 max-w-sm text-sm text-muted">
              Upload hierboven je eerste bestand. Daarna kun je het omzetten naar een ander formaat of
              naar iemand versturen.
            </p>
          </div>
        ) : (
          <ul>
            {data.files.map((file) => (
              <li
                key={file.id}
                className={cx(
                  "flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3 last:border-b-0",
                  fresh.has(file.id) && "animate-flash",
                  selected.has(file.id) && "bg-accent-soft/40",
                )}
              >
                <input
                  type="checkbox"
                  aria-label={`${file.name} selecteren`}
                  className="size-4 accent-accent"
                  checked={selected.has(file.id)}
                  onChange={() => toggle(file.id)}
                />
                <FileBadge ext={file.ext} />
                <div className="min-w-0 flex-1 basis-52">
                  <p className="truncate text-sm font-medium text-ink" title={file.name}>
                    {file.name}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
                    <span>{formatBytes(file.size)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateTime(file.createdAt)}</span>
                    {file.origin === "conversion" && <Badge tone="accent">Omgezet</Badge>}
                    {file.sharedIn > 0 && <Badge tone="ok">Gedeeld</Badge>}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={file.targets.length === 0}
                    title={file.targets.length === 0 ? "Voor dit bestandstype zijn geen conversies beschikbaar" : undefined}
                    onClick={() => setConverting(file)}
                  >
                    <ArrowRightLeft className="size-3.5" aria-hidden="true" />
                    Omzetten
                  </Button>
                  <Link href={`/transfers/new?files=${file.id}`} className={buttonClass("secondary", "sm")}>
                    <Send className="size-3.5" aria-hidden="true" />
                    Versturen
                  </Link>
                  <a
                    href={`/api/files/${file.id}/download`}
                    aria-label={`${file.name} downloaden`}
                    title="Downloaden"
                    className={buttonClass("ghost", "sm", "w-8 px-0")}
                  >
                    <Download className="size-4" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    aria-label={`${file.name} verwijderen`}
                    title="Verwijderen"
                    onClick={() => setDeleting([file])}
                    className={buttonClass("ghost", "sm", "w-8 px-0 hover:bg-danger-soft hover:text-danger")}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ConvertDialog file={converting} onClose={() => setConverting(null)} onConvert={convert} />

      <Modal
        open={deleting !== null}
        onClose={() => !deleteBusy && setDeleting(null)}
        title={deleting?.length === 1 ? "Bestand verwijderen?" : `${deleting?.length ?? 0} bestanden verwijderen?`}
        description={
          deleting?.length === 1
            ? `"${deleting[0].name}" wordt definitief verwijderd.`
            : "Deze bestanden worden definitief verwijderd."
        }
      >
        {sharedInDeletion > 0 && (
          <div className="mb-4">
            <Alert tone="warn">
              {sharedInDeletion === 1
                ? "Eén van deze bestanden zit in een actieve verzending"
                : `${sharedInDeletion} van deze bestanden zitten in een actieve verzending`}
              . Ontvangers kunnen het daarna niet meer downloaden.
            </Alert>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={deleteBusy} onClick={() => setDeleting(null)}>
            Annuleren
          </Button>
          <Button variant="danger" disabled={deleteBusy} onClick={() => void confirmDelete()}>
            Verwijderen
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function Meter({ label, value, used, limit }: { label: string; value: string; used: number; limit: number }) {
  const fraction = limit > 0 ? Math.min(1, used / limit) : 0;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px]">
        <span className="text-muted">{label}</span>
        <span className="font-medium tabular-nums text-ink">{value}</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={used}
        aria-valuetext={value}
        className="h-1.5 overflow-hidden rounded-full bg-paper-deep"
      >
        <div
          className={cx("h-full rounded-full", fraction > 0.9 ? "bg-danger" : "bg-accent")}
          style={{ width: `${fraction * 100}%` }}
        />
      </div>
    </div>
  );
}

function UsageCard({ usage }: { usage: Usage }) {
  return (
    <Card className="flex flex-col justify-center gap-4 p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-ink">Verbruik</p>
        <Badge>{usage.planLabel}</Badge>
      </div>
      <Meter
        label="Opslag"
        value={`${formatBytes(usage.storageUsed)} van ${formatBytes(usage.storageLimit)}`}
        used={usage.storageUsed}
        limit={usage.storageLimit}
      />
      <Meter
        label="Conversies deze maand"
        value={`${usage.conversionsUsed} van ${usage.conversionsLimit}`}
        used={usage.conversionsUsed}
        limit={usage.conversionsLimit}
      />
    </Card>
  );
}
