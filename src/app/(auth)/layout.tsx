import type { ReactNode } from "react";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-grid flex flex-1 flex-col items-center px-5 py-12 sm:justify-center">
      <div className="w-full max-w-[26rem]">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="animate-rise rounded-3xl border border-line bg-surface p-7 shadow-card sm:p-9">
          {children}
        </div>
      </div>
    </div>
  );
}
