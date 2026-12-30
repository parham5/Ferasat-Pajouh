import type { Locale } from "@/content/levels";
import { SITE } from "@/lib/content/site";
import { CONTACT } from "@/content/academy";
import { href } from "./paths";

export function SiteFooter({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const explore = [
    { path: "/about", label: t.nav.about },
    { path: "/courses", label: t.nav.courses },
    { path: "/finder", label: t.nav.finder },
    { path: "/teachers", label: t.nav.teachers },
    { path: "/virtual-academy", label: t.nav.academy },
  ];
  const learn = [
    { path: "/courses/english", label: t.landings.english.title },
    { path: "/courses/turkish", label: t.landings.turkish.title },
    { path: "/courses/children", label: t.landings.children.title },
    { path: "/courses/teenagers", label: t.landings.teenagers.title },
    { path: "/courses/adults", label: t.landings.adults.title },
    { path: "/placement", label: t.placement.title },
  ];
  const content = [
    { path: "/articles", label: t.nav.articles },
    { path: "/news", label: t.nav.news },
    { path: "/gallery", label: t.nav.gallery },
    { path: "/faq", label: t.nav.faq },
    { path: "/verify", label: t.errors.verifyLink },
  ];
  const account = [
    { path: "/login", label: t.nav.login },
    { path: "/register", label: t.nav.register },
    { path: "/forgot-password", label: t.auth.forgotTitle },
    { path: "/privacy", label: t.legal.privacyTitle },
    { path: "/terms", label: t.legal.termsTitle },
  ];
  return (
    <footer className="surface-dark bg-charcoal text-ivory">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 md:grid-cols-2 md:px-8 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 28 34" className="h-9 w-auto fill-orange" aria-hidden="true">
              <path d="M0 34V16C0 9 5 6 14 0c9 6 14 9 14 16v18h-8V18c0-3-2-5-6-8-4 3-6 5-6 8v16z" />
            </svg>
            <span className="text-lg font-semibold">{locale === "fa" ? "آموزشگاه زبان فراست‌پژوه" : "Ferasat Pajouh Language Academy"}</span>
          </div>
          <p className="mt-3 max-w-sm text-ivory/75">{t.footer.tagline}</p>
          <p className="mt-4 flex items-center gap-2 text-sm text-gold">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
            {t.footer.location}
          </p>
        </div>
        <FooterCol title={t.footer.explore} links={explore.map((l) => ({ ...l, href: href(locale, l.path) }))} />
        <FooterCol title={t.footer.learn} links={learn.map((l) => ({ ...l, href: href(locale, l.path) }))} />
        <div className="space-y-6">
          <FooterCol title={t.footer.account} links={[...account, ...content].map((l) => ({ ...l, href: href(locale, l.path) }))} />
        </div>
      </div>
      <div className="border-t border-ivory/15">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-5 text-xs text-ivory/65 md:flex-row md:items-center md:justify-between md:px-8">
          <p>
            © {new Date().getFullYear()} — {t.footer.rights}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {CONTACT.phone && (
              <a href={`tel:${CONTACT.phone}`} className="inline-flex items-center gap-1.5 text-ivory hover:text-orange" dir="ltr">
                <span>{t.footer.phone}:</span>
                <span>{CONTACT.phone}</span>
              </a>
            )}
            <span>{t.footer.ogCredit}</span>
            {process.env.FERASAT_DEMO === "1" && <span>{t.footer.demoNotice}</span>}
          </div>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <h2 className="mb-3 text-sm font-bold text-gold">{title}</h2>
      <ul className="space-y-1.5 text-sm text-ivory/80">
        {links.map((l) => (
          <li key={l.href}>
            <a href={l.href} className="hover:text-orange">
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
