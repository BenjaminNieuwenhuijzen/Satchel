/** Opmaak van getallen en datums voor de Nederlandse interface. */

const UNITS = ["B", "kB", "MB", "GB", "TB"];

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = value >= 100 || unit === 1 ? 0 : 1;
  return `${value.toLocaleString("nl-NL", { maximumFractionDigits: digits })} ${UNITS[unit]}`;
}

// Vaste tijdzone, zodat server en browser exact dezelfde tekst opleveren.
const TIME_ZONE = "Europe/Amsterdam";

const DATE = new Intl.DateTimeFormat("nl-NL", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: TIME_ZONE,
});

const DATE_TIME = new Intl.DateTimeFormat("nl-NL", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TIME_ZONE,
});

const LONG_DATE = new Intl.DateTimeFormat("nl-NL", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: TIME_ZONE,
});

export function formatDate(timestamp: number): string {
  return DATE.format(timestamp);
}

export function formatDateTime(timestamp: number): string {
  return DATE_TIME.format(timestamp);
}

export function formatLongDate(timestamp: number): string {
  return LONG_DATE.format(timestamp);
}

export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** "over 3 dagen", "over 5 uur" — voor verloopdatums die in de toekomst liggen. */
export function formatRemaining(timestamp: number, from: number): string {
  const ms = timestamp - from;
  if (ms <= 0) return "verlopen";
  const hours = Math.round(ms / (60 * 60 * 1000));
  if (hours < 1) return "over minder dan een uur";
  if (hours < 48) return `over ${hours} uur`;
  return `over ${Math.round(hours / 24)} dagen`;
}
