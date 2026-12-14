import Link from "next/link";

export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-accent" />
      <path
        d="M12 10V9a4 4 0 0 1 8 0v1"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-surface"
      />
      <rect x="6" y="10" width="20" height="15" rx="3.5" className="fill-surface" />
      <path
        d="M6 14.5c3.2 3 6.5 4.5 10 4.5s6.800-1.500 10-4.500"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-accent"
      />
      <rect x="14" y="17" width="4" height="5" rx="1.200" className="fill-accent" />
    </svg>
  );
}

/** Met `compact` valt op smalle schermen de naam weg en blijft alleen het beeldmerk over. */
export function Logo({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} aria-label="Satchel" className="inline-flex shrink-0 items-center gap-2.5 rounded-lg">
      <LogoMark />
      <span
        className={`font-display text-[1.35rem] font-semibold leading-none text-ink ${compact ? "hidden sm:inline" : ""}`}
      >
        Satchel
      </span>
    </Link>
  );
}
