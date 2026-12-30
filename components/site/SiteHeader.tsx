"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import type { Locale } from "@/content/levels";
import { SITE } from "@/lib/content/site";
import { CONTACT } from "@/content/academy";
import { href, otherLocaleHref, portalHref } from "./paths";
import { Icon } from "@/components/ui/kit";

export type HeaderUser = { firstName: string; role: "STUDENT" | "TEACHER" | "ADMIN" } | null;

const PUBLIC_LINKS: { path: string; key: keyof (typeof SITE)["fa"]["nav"] }[] = [
  { path: "/", key: "home" },
  { path: "/about", key: "about" },
  { path: "/courses", key: "courses" },
  { path: "/finder", key: "finder" },
  { path: "/teachers", key: "teachers" },
  { path: "/articles", key: "articles" },
  { path: "/news", key: "news" },
  { path: "/gallery", key: "gallery" },
  { path: "/faq", key: "faq" },
  { path: "/contact", key: "contact" },
  { path: "/virtual-academy", key: "academy" },
];

export function SiteHeader({ locale, user }: { locale: Locale; user: HeaderUser }) {
  const t = SITE[locale];
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const primary = PUBLIC_LINKS.slice(0, 6);
  const secondary = PUBLIC_LINKS.slice(6);
  const isActive = (path: string) => {
    const target = href(locale, path);
    if (path === "/") return pathname === target;
    return pathname === target || pathname.startsWith(`${target}/`);
  };
  const loginUrl = `${href(locale, "/login")}?next=${encodeURIComponent(pathname)}`;

  return (
    <header className="no-print sticky top-0 z-40 bg-charcoal text-ivory">
      <div className="mx-auto flex h-(--header) max-w-7xl items-center justify-between gap-3 px-4 md:px-8">
        <a href={href(locale, "/")} className="flex items-center gap-2.5 whitespace-nowrap font-semibold">
          <svg viewBox="0 0 28 34" className="h-7 w-auto fill-orange" aria-hidden="true">
            <path d="M0 34V16C0 9 5 6 14 0c9 6 14 9 14 16v18h-8V18c0-3-2-5-6-8-4 3-6 5-6 8v16z" />
          </svg>
          <span className="text-base md:text-lg">{locale === "fa" ? "فراست‌پژوه" : "Ferasat Pajouh"}</span>
        </a>

        <nav aria-label={t.nav.label} className="hidden items-center gap-4 text-sm lg:flex xl:gap-6">
          {primary.map((l) => (
            <a key={l.path} href={href(locale, l.path)} aria-current={isActive(l.path) ? "page" : undefined} className="thread min-h-11 inline-flex items-center">
              {t.nav[l.key]}
            </a>
          ))}
          <details className="relative">
            <summary className="thread min-h-11 inline-flex list-none items-center gap-1">
              {t.nav.more} <Icon name="arrow" className="size-3.5 rotate-90" />
            </summary>
            <div className="absolute end-0 top-full z-50 mt-1 min-w-48 rounded border border-ivory/15 bg-charcoal p-2 shadow-lg">
              {secondary.map((l) => (
                <a key={l.path} href={href(locale, l.path)} className="block rounded px-3 py-2 hover:bg-ivory/10" aria-current={isActive(l.path) ? "page" : undefined}>
                  {t.nav[l.key]}
                </a>
              ))}
              <a href={href(locale, "/verify")} className="block rounded px-3 py-2 hover:bg-ivory/10">
                {t.errors.verifyLink}
              </a>
            </div>
          </details>
        </nav>

        <div className="flex items-center gap-2">
          <a href={otherLocaleHref(locale, pathname)} lang={locale === "fa" ? "en" : "fa"} hrefLang={locale === "fa" ? "en" : "fa"} className="hidden min-h-10 items-center gap-1 px-2 text-sm text-gold hover:text-orange sm:inline-flex">
            <Icon name="globe" className="size-4" />
            {locale === "fa" ? "EN" : "فا"}
          </a>
          {user ? (
            <a href={portalHref(locale, user.role)} className="btn btn-sm hidden sm:inline-flex">
              {t.nav.portal}
            </a>
          ) : (
            <>
              <a href={loginUrl} className="hidden min-h-10 items-center px-2 text-sm sm:inline-flex">
                {t.nav.login}
              </a>
              <a href={href(locale, "/register")} className="btn btn-sm hidden sm:inline-flex">
                {t.nav.register}
              </a>
            </>
          )}
          {CONTACT.phone && (
            <a href={`tel:${CONTACT.phone}`} className="hidden min-h-10 items-center gap-1.5 px-2 text-sm text-ivory/90 hover:text-orange xl:inline-flex" dir="ltr">
              <Icon name="phone" className="size-4" />
              {CONTACT.phone}
            </a>
          )}
          <button type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center lg:hidden" aria-expanded={open} aria-controls="site-mobile-menu" onClick={() => setOpen((v) => !v)}>
            <Icon name={open ? "x" : "menu"} title={open ? t.nav.close : t.nav.menu} />
          </button>
        </div>
      </div>

      {open && (
        <div id="site-mobile-menu" className="border-t border-ivory/15 bg-charcoal px-4 pb-5 pt-2 lg:hidden">
          <nav aria-label={t.nav.label} className="grid grid-cols-2 gap-1 text-[0.95rem]">
            {PUBLIC_LINKS.map((l) => (
              <a key={l.path} href={href(locale, l.path)} onClick={() => setOpen(false)} aria-current={isActive(l.path) ? "page" : undefined} className="rounded px-3 py-2.5 hover:bg-ivory/10 aria-[current=page]:text-orange">
                {t.nav[l.key]}
              </a>
            ))}
            <a href={href(locale, "/verify")} onClick={() => setOpen(false)} className="rounded px-3 py-2.5 hover:bg-ivory/10">
              {t.errors.verifyLink}
            </a>
          </nav>
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-ivory/15 pt-3">
            {user ? (
              <a href={portalHref(locale, user.role)} className="btn btn-sm">
                {t.nav.portal}
              </a>
            ) : (
              <>
                <a href={loginUrl} className="btn btn-sm btn-outline" style={{ color: "var(--color-ivory)" }}>
                  {t.nav.login}
                </a>
                <a href={href(locale, "/register")} className="btn btn-sm">
                  {t.nav.register}
                </a>
              </>
            )}
            <a href={otherLocaleHref(locale, pathname)} className="inline-flex min-h-10 items-center gap-1 px-2 text-sm text-gold">
              <Icon name="globe" className="size-4" />
              {locale === "fa" ? "English" : "فارسی"}
            </a>
            {CONTACT.phone && (
              <a href={`tel:${CONTACT.phone}`} className="inline-flex min-h-10 items-center gap-1.5 px-2 text-sm" dir="ltr">
                <Icon name="phone" className="size-4" />
                {CONTACT.phone}
              </a>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
