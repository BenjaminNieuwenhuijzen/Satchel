"use client";

import { useState } from "react";
import { CircleAlert, CircleCheck, Download, LoaderCircle, X } from "lucide-react";
import { buttonClass } from "@/components/ui";
import type { ConversionItem } from "@/lib/api-types";
import { cx } from "@/lib/cx";
import { shortLabel } from "@/lib/formats";

const STATUS_TEXT: Record<ConversionItem["status"], string> = {
  queued: "In de wachtrij",
  running: "Bezig met omzetten…",
  done: "Klaar",
  failed: "Mislukt",
};

/** Zoveel meldingen staan er standaard; de rest zit achter "Toon alle". */
const COLLAPSED_COUNT = 4;

const isActive = (conversion: ConversionItem) =>
  conversion.status === "queued" || conversion.status === "running";

export function ConversionList({
  conversions,
  existingFileIds,
  onDismiss,
  onDismissFinished,
}: {
  conversions: ConversionItem[];
  /** Bestanden die nog bestaan; een resultaat kan intussen verwijderd zijn. */
  existingFileIds: Set<string>;
  onDismiss: (id: string) => void;
  onDismissFinished: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (conversions.length === 0) return null;

  // Lopend werk bovenaan, daaronder wat net klaar is.
  const ordered = [...conversions.filter(isActive), ...conversions.filter((c) => !isActive(c))];
  const visible = expanded ? ordered : ordered.slice(0, COLLAPSED_COUNT);
  const hidden = ordered.length - visible.length;
  const finished = ordered.filter((conversion) => !isActive(conversion)).length;

  return (
    <section aria-label="Conversies">
      <div className="mb-2 flex min-h-7 items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-muted">Conversies</h2>
        {finished > 1 && (
          <button
            type="button"
            onClick={onDismissFinished}
            className="rounded-full px-2 py-1 text-[13px] font-medium text-muted hover:bg-paper-deep hover:text-ink"
          >
            Wis afgeronde
          </button>
        )}
      </div>
      <ul className="space-y-2">
        {visible.map((conversion) => {
          const active = isActive(conversion);
          const hasOutput =
            conversion.status === "done" &&
            conversion.outputFileId !== null &&
            existingFileIds.has(conversion.outputFileId);
          return (
            <li
              key={conversion.id}
              className={cx(
                "flex items-center gap-3 rounded-xl border px-4 py-3",
                conversion.status === "failed" ? "border-danger/25 bg-danger-soft/50" : "border-line bg-surface",
              )}
            >
              {active ? (
                <LoaderCircle className="size-5 shrink-0 animate-spin text-accent" aria-hidden="true" />
              ) : conversion.status === "done" ? (
                <CircleCheck className="size-5 shrink-0 text-ok" aria-hidden="true" />
              ) : (
                <CircleAlert className="size-5 shrink-0 text-danger" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">
                  {conversion.sourceName}
                  <span className="mx-1.5 text-faint">→</span>
                  {shortLabel(conversion.target)}
                </p>
                <p
                  className={cx("text-[13px]", conversion.status === "failed" ? "text-danger" : "text-muted")}
                  aria-live="polite"
                >
                  {conversion.status === "failed" && conversion.error
                    ? conversion.error
                    : STATUS_TEXT[conversion.status]}
                </p>
              </div>
              {hasOutput && (
                <a
                  href={`/api/files/${conversion.outputFileId}/download`}
                  className={buttonClass("secondary", "sm")}
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  Download
                </a>
              )}
              {!active && (
                <button
                  type="button"
                  onClick={() => onDismiss(conversion.id)}
                  aria-label={`Melding over ${conversion.sourceName} sluiten`}
                  className="-m-1 rounded-full p-1 text-muted hover:bg-paper-deep hover:text-ink"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {(hidden > 0 || (expanded && ordered.length > COLLAPSED_COUNT)) && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="mt-2 rounded-full px-2 py-1 text-[13px] font-medium text-accent hover:bg-accent-soft"
        >
          {expanded ? "Toon minder" : `Toon alle ${ordered.length} conversies`}
        </button>
      )}
    </section>
  );
}
