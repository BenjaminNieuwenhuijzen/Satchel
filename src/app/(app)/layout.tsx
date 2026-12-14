import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/logo";
import { NavLinks, NavLinksFallback } from "@/components/nav-links";
import { Skeleton } from "@/components/ui";
import { UserMenu } from "@/components/user-menu";
import { requireUser } from "@/server/auth/session";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-5 sm:gap-8">
          <Logo href="/files" compact />
          {/* De actieve link hangt af van de URL, die bij het voorbereiden van de pagina nog niet altijd bekend is. */}
          <Suspense fallback={<NavLinksFallback />}>
            <NavLinks />
          </Suspense>
          <div className="ml-auto shrink-0">
            <Suspense fallback={<Skeleton className="size-9 rounded-full" />}>
              <CurrentUserMenu />
            </Suspense>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10">{children}</main>
    </div>
  );
}

async function CurrentUserMenu() {
  const user = await requireUser();
  return <UserMenu name={user.name} email={user.email} />;
}
