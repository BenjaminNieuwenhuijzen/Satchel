"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/lib/cx";

const LINKS = [
  { href: "/files", label: "Bestanden" },
  { href: "/transfers", label: "Verzendingen" },
];

function Links({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Hoofdnavigatie" className="flex items-center gap-1">
      {LINKS.map((link) => {
        const active = pathname === link.href || pathname?.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "rounded-full px-3 py-1.5 text-sm font-medium transition-colors sm:px-3.5",
              active ? "bg-ink text-surface" : "text-ink-soft hover:bg-paper-deep",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function NavLinks() {
  return <Links pathname={usePathname()} />;
}

/** Dezelfde links zonder actieve markering, voor zolang de URL nog onbekend is. */
export function NavLinksFallback() {
  return <Links pathname={null} />;
}
