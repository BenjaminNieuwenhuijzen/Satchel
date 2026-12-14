import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="bg-grid flex flex-1 flex-col items-center justify-center px-5 py-16 text-center">
      <Logo />
      <h1 className="font-display mt-10 text-4xl font-semibold">Pagina niet gevonden</h1>
      <p className="mt-3 max-w-sm text-[15px] text-muted">
        Deze pagina bestaat niet (meer). Misschien is de link onvolledig of is het bestand verwijderd.
      </p>
      <Link href="/" className={buttonClass("primary", "md", "mt-8")}>
        Naar de startpagina
      </Link>
    </div>
  );
}
