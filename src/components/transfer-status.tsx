import { Badge } from "@/components/ui";

const LABELS = {
  active: { tone: "ok", text: "Actief" },
  expired: { tone: "neutral", text: "Verlopen" },
  revoked: { tone: "danger", text: "Ingetrokken" },
} as const;

export function TransferStatus({ state }: { state: keyof typeof LABELS }) {
  const { tone, text } = LABELS[state];
  return <Badge tone={tone}>{text}</Badge>;
}
