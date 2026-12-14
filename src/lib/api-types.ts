/** Vorm van de gegevens die de bestanden-API naar de browser stuurt. */

export type TargetOption = {
  ext: string;
  label: string;
  kind: string;
  note: string | null;
};

export type FileItem = {
  id: string;
  name: string;
  ext: string;
  size: number;
  origin: "upload" | "conversion";
  createdAt: number;
  targets: TargetOption[];
  /** Aantal actieve verzendingen waar dit bestand in zit. */
  sharedIn: number;
};

export type ConversionItem = {
  id: string;
  sourceFileId: string | null;
  sourceName: string;
  target: string;
  status: "queued" | "running" | "done" | "failed";
  error: string | null;
  outputFileId: string | null;
  createdAt: number;
  finishedAt: number | null;
};

export type Usage = {
  planLabel: string;
  storageUsed: number;
  storageLimit: number;
  maxFileBytes: number;
  conversionsUsed: number;
  conversionsLimit: number;
};

export type FilesPayload = {
  files: FileItem[];
  conversions: ConversionItem[];
  usage: Usage;
};
