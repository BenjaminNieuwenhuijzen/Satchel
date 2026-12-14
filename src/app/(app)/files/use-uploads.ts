"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FileItem } from "@/lib/api-types";
import { formatBytes } from "@/lib/format";

export type UploadItem = {
  id: string;
  name: string;
  size: number;
  /** Voortgang tussen 0 en 1. */
  progress: number;
  status: "waiting" | "uploading" | "error";
  error?: string;
};

const PARALLEL_UPLOADS = 3;

/**
 * Stuurt één bestand als kale request-body naar de server. XMLHttpRequest in
 * plaats van fetch, omdat alleen die de voortgang van een upload doorgeeft.
 */
function send(file: File, onProgress: (fraction: number) => void): Promise<FileItem> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/files");
    xhr.responseType = "json";
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      const body = xhr.response as { file?: FileItem; error?: string } | null;
      if (xhr.status === 201 && body?.file) resolve(body.file);
      else reject(new Error(body?.error ?? "Uploaden is mislukt."));
    };
    xhr.onerror = () => reject(new Error("De verbinding is verbroken tijdens het uploaden."));
    xhr.send(file);
  });
}

/** Voert taken uit met een maximum aantal tegelijk; de rest wacht op zijn beurt. */
function createRunner(limit: number) {
  const waiting: (() => Promise<void>)[] = [];
  let active = 0;
  const pump = () => {
    while (active < limit && waiting.length > 0) {
      const task = waiting.shift()!;
      active += 1;
      void task().finally(() => {
        active -= 1;
        pump();
      });
    }
  };
  return (task: () => Promise<void>) => {
    waiting.push(task);
    pump();
  };
}

export function useUploads(maxFileBytes: number, onUploaded: (file: FileItem) => void) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [enqueue] = useState(() => createRunner(PARALLEL_UPLOADS));

  // De wachtrij loopt door over meerdere renders heen; lees de callback daarom via een ref.
  const onUploadedRef = useRef(onUploaded);
  useEffect(() => {
    onUploadedRef.current = onUploaded;
  }, [onUploaded]);

  const patch = useCallback((id: string, changes: Partial<UploadItem>) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }, []);

  const upload = useCallback(
    (id: string, file: File) => {
      patch(id, { status: "uploading" });
      return send(file, (progress) => patch(id, { progress })).then(
        (uploaded) => {
          setItems((current) => current.filter((item) => item.id !== id));
          onUploadedRef.current(uploaded);
        },
        (error: Error) => patch(id, { status: "error", error: error.message }),
      );
    },
    [patch],
  );

  const add = useCallback(
    (files: File[]) => {
      const accepted: { id: string; file: File }[] = [];
      const added: UploadItem[] = files.map((file) => {
        const item: UploadItem = {
          id: crypto.randomUUID(),
          name: file.name,
          size: file.size,
          progress: 0,
          status: "waiting",
        };
        // Vooraf controleren scheelt een upload die de server toch weigert.
        if (file.size === 0) {
          return { ...item, status: "error", error: "Dit bestand is leeg (of het is een map)." };
        }
        if (file.size > maxFileBytes) {
          return { ...item, status: "error", error: `Te groot: maximaal ${formatBytes(maxFileBytes)} per bestand.` };
        }
        accepted.push({ id: item.id, file });
        return item;
      });
      // Eerst tonen, dan starten: de statuswijziging moet een bestaande regel treffen.
      setItems((current) => [...current, ...added]);
      for (const { id, file } of accepted) enqueue(() => upload(id, file));
    },
    [maxFileBytes, enqueue, upload],
  );

  const dismiss = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  return { items, add, dismiss };
}
