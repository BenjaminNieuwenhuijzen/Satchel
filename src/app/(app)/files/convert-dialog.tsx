"use client";

import { useState } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { FileBadge } from "@/components/file-badge";
import { Modal } from "@/components/modal";
import { Alert } from "@/components/ui";
import type { FileItem } from "@/lib/api-types";

type Props = {
  file: FileItem | null;
  onClose: () => void;
  /** Start de conversie; gooit een Error met een toonbare melding als dat niet lukt. */
  onConvert: (file: FileItem, target: string) => Promise<void>;
};

export function ConvertDialog({ file, onClose, onConvert }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setBusy(null);
    setError(null);
    onClose();
  };

  const choose = async (target: string) => {
    if (!file || busy) return;
    setBusy(target);
    setError(null);
    try {
      await onConvert(file, target);
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "De conversie kon niet worden gestart.");
      setBusy(null);
    }
  };

  return (
    <Modal
      open={file !== null}
      onClose={close}
      title="Omzetten naar…"
      description={
        file && (
          <span className="flex items-center gap-2">
            <FileBadge ext={file.ext} size="sm" />
            <span className="truncate">{file.name}</span>
          </span>
        )
      }
    >
      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}
      <ul className="grid gap-2 sm:grid-cols-2">
        {file?.targets.map((target) => (
          <li key={target.ext}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => choose(target.ext)}
              className="group flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-3 text-left transition-colors hover:border-accent hover:bg-accent-soft/40 disabled:opacity-60"
            >
              <FileBadge ext={target.ext} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{target.label}</span>
                {target.note && <span className="block text-xs leading-snug text-muted">{target.note}</span>}
              </span>
              {busy === target.ext ? (
                <LoaderCircle className="size-4 shrink-0 animate-spin text-accent" aria-hidden="true" />
              ) : (
                <ArrowRight
                  className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                  aria-hidden="true"
                />
              )}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13px] text-muted">
        Het origineel blijft bewaard; het resultaat verschijnt als nieuw bestand in je overzicht.
      </p>
    </Modal>
  );
}
