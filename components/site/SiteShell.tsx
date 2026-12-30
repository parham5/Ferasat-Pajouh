import type { ReactNode } from "react";
import type { Locale } from "@/content/levels";
import { SITE } from "@/lib/content/site";
import { SiteHeader, type HeaderUser } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";

export function SiteShell({ locale, user, children }: { locale: Locale; user: HeaderUser; children: ReactNode }) {
  const t = SITE[locale];
  return (
    <div className="surface flex min-h-dvh flex-col">
      <a href="#main" className="btn sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50">
        {t.nav.skip}
      </a>
      <SiteHeader locale={locale} user={user} />
      <main id="main" className="grow">
        {children}
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** Standard page container used by every public inner page. */
export function Page({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <div className={`mx-auto w-full px-5 py-10 md:px-8 md:py-14 ${wide ? "max-w-7xl" : "max-w-5xl"}`}>{children}</div>;
}
