"use client";

import { useRef, useState } from "react";
import { CircleAlert, CloudUpload, X } from "lucide-react";
import { cx } from "@/lib/cx";
import { formatBytes } from "@/lib/format";
import type { UploadItem } from "./use-uploads";

export function UploadZone({
  maxFileBytes,
  onFiles,
}: {
  maxFileBytes: number;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        // Alleen als de muis het vak echt verlaat, niet bij een element erbinnen.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        onFiles([...event.dataTransfer.files]);
      }}
      className={cx(
        "relative flex min-h-44 flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors",
        dragging ? "border-accent bg-accent-soft/60" : "border-line-strong bg-surface/70 hover:border-faint",
      )}
    >
      <span
        className={cx(
          "mb-3 flex size-12 items-center justify-center rounded-full transition-colors",
          dragging ? "bg-accent text-white" : "bg-accent-soft text-accent-strong",
        )}
      >
        <CloudUpload className="size-6" aria-hidden="true" />
      </span>
      <p className="text-[15px] font-medium text-ink">
        Sleep bestanden hierheen of{" "}
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="rounded text-accent underline underline-offset-4 hover:text-accent-strong"
        >
          kies ze op je apparaat
        </button>
      </p>
      <p className="mt-1 text-[13px] text-muted">Tot {formatBytes(maxFileBytes)} per bestand</p>
      <input
        ref={input}
        type="file"
        multiple
        className="sr-only"
        aria-label="Bestanden uploaden"
        tabIndex={-1}
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          // Leegmaken, zodat hetzelfde bestand opnieuw gekozen kan worden.
          event.target.value = "";
        }}
      />
    </div>
  );
}

export function UploadList({
  items,
  onDismiss,
}: {
  items: UploadItem[];
  onDismiss: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-2" aria-label="Uploads">
      {items.map((item) => (
        <li
          key={item.id}
          className={cx(
            "rounded-xl border px-4 py-3",
            item.status === "error" ? "border-danger/25 bg-danger-soft/50" : "border-line bg-surface",
          )}
        >
          <div className="flex items-center gap-3">
            {item.status === "error" && <CircleAlert className="size-4 shrink-0 text-danger" aria-hidden="true" />}
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{item.name}</p>
            <p className="shrink-0 text-[13px] tabular-nums text-muted">
              {item.status === "error"
                ? formatBytes(item.size)
                : item.status === "waiting"
                  ? "Wacht…"
                  : `${Math.round(item.progress * 100)}%`}
            </p>
            {item.status === "error" && (
              <button
                type="button"
                onClick={() => onDismiss(item.id)}
                aria-label={`Melding over ${item.name} sluiten`}
                className="-m-1 rounded-full p-1 text-muted hover:bg-paper-deep hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
          {item.status === "error" ? (
            <p className="mt-1 text-[13px] text-danger">{item.error}</p>
          ) : (
            <div
              role="progressbar"
              aria-label={`Upload van ${item.name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(item.progress * 100)}
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-deep"
            >
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-200"
                style={{ width: `${Math.max(2, item.progress * 100)}%` }}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
