import Link from "next/link";
import { ArrowRight, ArrowRightLeft, Send, ShieldCheck } from "lucide-react";
import { FileBadge } from "@/components/file-badge";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/ui";

const FEATURES = [
  {
    icon: ArrowRightLeft,
    title: "Omzetten",
    text: "Van Word naar pdf, van video naar mp3, van foto naar WebP. Kies het doelformaat en Satchel doet de rest.",
  },
  {
    icon: Send,
    title: "Versturen",
    text: "Deel bestanden met een link of mail ze direct naar ontvangers, met een eigen bericht erbij.",
  },
  {
    icon: ShieldCheck,
    title: "Grip houden",
    text: "Zet een wachtwoord en een verloopdatum op elke verzending, zie of er gedownload is en trek de link in wanneer je wilt.",
  },
];

const FORMAT_GROUPS = [
  { label: "Documenten", formats: ["pdf", "docx", "odt", "rtf", "txt", "epub", "md", "html"] },
  { label: "Spreadsheets en presentaties", formats: ["xlsx", "ods", "csv", "pptx", "odp"] },
  { label: "Afbeeldingen", formats: ["jpg", "png", "webp", "avif", "gif", "tiff", "svg"] },
  { label: "Audio en video", formats: ["mp3", "wav", "flac", "ogg", "mp4", "webm", "mov", "mkv"] },
  { label: "Data", formats: ["json", "yaml", "csv"] },
];

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/login" className={buttonClass("ghost", "md")}>
            Inloggen
          </Link>
          <Link href="/register" className={buttonClass("primary", "md")}>
            Gratis starten
          </Link>
        </nav>
      </header>

      <main className="flex-1">
        <section className="bg-grid border-y border-line">
          <div className="mx-auto grid max-w-5xl items-center gap-12 px-5 py-20 lg:grid-cols-[1.1fr_1fr] lg:py-28">
            <div className="animate-rise">
              <p className="mb-4 text-[13px] font-semibold tracking-[0.14em] text-accent uppercase">
                Bestanden omzetten en versturen
              </p>
              <h1 className="font-display text-5xl leading-[1.04] font-semibold text-ink sm:text-6xl">
                Elk bestand, in het juiste formaat, bij de juiste persoon.
              </h1>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
                Upload je bestand, zet het om naar wat de ontvanger nodig heeft en stuur het door met een
                beveiligde link. Zonder losse tools, zonder bijlagen die te groot zijn.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/register" className={buttonClass("accent", "lg")}>
                  Maak een gratis account
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link href="/login" className={buttonClass("secondary", "lg")}>
                  Ik heb al een account
                </Link>
              </div>
              <p className="mt-4 text-sm text-faint">2 GB opslag en 100 conversies per maand, gratis.</p>
            </div>

            <div aria-hidden="true" className="animate-rise relative mx-auto w-full max-w-sm [animation-delay:120ms]">
              <div className="rotate-[-2deg] rounded-3xl border border-line bg-surface p-5 shadow-lift">
                <div className="flex items-center gap-3 rounded-2xl border border-line bg-paper/60 p-3">
                  <FileBadge ext="docx" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">Offerte voorjaar.docx</p>
                    <p className="text-[13px] text-muted">412 kB</p>
                  </div>
                </div>
                <div className="my-3 flex items-center justify-center gap-2 text-[13px] font-medium text-accent">
                  <ArrowRightLeft className="size-4" />
                  omzetten naar pdf
                </div>
                <div className="flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent-soft/50 p-3">
                  <FileBadge ext="pdf" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">Offerte voorjaar.pdf</p>
                    <p className="text-[13px] text-muted">188 kB · klaar</p>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between rounded-2xl bg-ink px-4 py-3 text-surface">
                  <span className="text-sm font-medium">Verstuurd naar 2 ontvangers</span>
                  <Send className="size-4" />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-5 py-20">
          <div className="grid gap-6 md:grid-cols-3">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="rounded-2xl border border-line bg-surface p-6 shadow-card">
                <span className="mb-4 flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
                  <feature.icon className="size-5" aria-hidden="true" />
                </span>
                <h2 className="font-display text-xl font-semibold">{feature.title}</h2>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{feature.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-line bg-paper-deep/50">
          <div className="mx-auto max-w-5xl px-5 py-20">
            <h2 className="font-display text-3xl font-semibold">Werkt met de formaten die je dagelijks tegenkomt</h2>
            <p className="mt-2 max-w-2xl text-[15px] text-muted">
              Binnen elke groep zet je bestanden onderling om; documenten, spreadsheets en presentaties ook
              naar pdf.
            </p>
            <dl className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
              {FORMAT_GROUPS.map((group) => (
                <div key={group.label}>
                  <dt className="mb-3 text-sm font-medium text-ink">{group.label}</dt>
                  <dd className="flex flex-wrap gap-2">
                    {group.formats.map((format) => (
                      <FileBadge key={format} ext={format} />
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-muted">
          <span>Satchel — bestanden omzetten en versturen</span>
          <Link href="/register" className="font-medium text-accent underline-offset-4 hover:underline">
            Account aanmaken
          </Link>
        </div>
      </footer>
    </div>
  );
}
