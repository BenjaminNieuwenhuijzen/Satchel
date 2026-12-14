const MB = 1024 * 1024;
const GB = 1024 * MB;

export type PlanId = "free" | "pro";

export type Plan = {
  id: PlanId;
  label: string;
  /** Grootste bestand dat geüpload mag worden. */
  maxFileBytes: number;
  /** Totale opslag voor uploads en conversies samen. */
  storageBytes: number;
  conversionsPerMonth: number;
  /** Aantal e-mailontvangers per 24 uur (rem op misbruik). */
  recipientsPerDay: number;
  /** Langste geldigheid van een verzending, in dagen. */
  maxTransferDays: number;
};

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    label: "Gratis",
    maxFileBytes: 250 * MB,
    storageBytes: 2 * GB,
    conversionsPerMonth: 100,
    recipientsPerDay: 30,
    maxTransferDays: 7,
  },
  pro: {
    id: "pro",
    label: "Pro",
    maxFileBytes: 2 * GB,
    storageBytes: 100 * GB,
    conversionsPerMonth: 5000,
    recipientsPerDay: 500,
    maxTransferDays: 90,
  },
};

export function planFor(id: string): Plan {
  return PLANS[id as PlanId] ?? PLANS.free;
}

/** Keuzes voor de geldigheid van een verzending, in dagen. */
export const EXPIRY_CHOICES = [1, 3, 7, 14, 30, 90] as const;

export const MAX_RECIPIENTS_PER_TRANSFER = 10;
export const MAX_FILES_PER_TRANSFER = 50;
