"use client";
import { SITE } from "@/lib/content/site";


import { useState } from "react";
import { COPY } from "@/content/copy";
import type { Locale } from "@/content/levels";
import { useDesk } from "@/lib/desk";
import { goTo, useExperience, type DialogName } from "@/lib/store";

export function Header({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const openDialog = useExperience((s) => s.openDialog);
  const kept = useDesk((s) => s.courses.length);
  const [menu, setMenu] = useState(false);

  const open = (dialog: DialogName) => {
    setMenu(false);
    openDialog(dialog);
  };
  const items = (
    <>
      <a className="thread inline-flex min-h-11 items-center" href={locale==="fa"?"/login":"/en/login"}>{SITE[locale].nav.login}</a>
      <a className="thread inline-flex min-h-11 items-center" href={locale==="fa"?"/academy":"/en/academy"}>{SITE[locale].nav.academy}</a>
      <button type="button" className="thread min-h-11" onClick={() => open("placement")}>
        {t.nav.placement}
      </button>
      <button type="button" className="thread min-h-11" onClick={() => open("desk")}>
        {t.nav.desk}
        {kept > 0 && <span className="ms-2 inline-block min-w-6 bg-gold px-1.5 text-center text-sm font-semibold leading-6 text-charcoal">{kept.toLocaleString(locale === "fa" ? "fa-IR" : "en")}</span>}
      </button>
      <button type="button" className="thread min-h-11" onClick={() => open("graphics")}>
        {t.nav.graphics}
      </button>
    </>
  );

  return (
    <header className="fixed inset-x-0 top-0 z-40 bg-charcoal text-ivory">
      <div className="flex h-(--header) items-center justify-between gap-4 px-5 md:px-10">
        <a href={locale === "fa" ? "/" : "/en"} className="flex items-center gap-3 whitespace-nowrap font-semibold" aria-label={t.academy}>
          <svg viewBox="0 0 28 34" className="h-8 w-auto fill-orange" aria-hidden="true">
            <path d="M0 34V16C0 9 5 6 14 0c9 6 14 9 14 16v18h-8V18c0-3-2-5-6-8-4 3-6 5-6 8v16z" />
          </svg>
          <span className="text-base sm:text-lg">{t.wordmark}</span>
        </a>
        <nav aria-label={t.nav.label} className="flex items-center gap-3 sm:gap-5 text-[0.95rem] xl:gap-6">
          <button type="button" className="thread hidden min-h-11 sm:block" onClick={() => goTo("courses")}>
            {t.nav.courses}
          </button>
          <div className="hidden items-center gap-5 lg:flex xl:gap-6">{items}</div>
          <a href={t.other.href} lang={t.other.lang} hrefLang={t.other.lang} className="thread inline-flex min-h-11 items-center text-gold">
            {t.other.label}
          </a>
          <button type="button" className="min-h-11 min-w-11 lg:hidden" aria-expanded={menu} aria-controls="small-menu" onClick={() => setMenu((value) => !value)}>
            {menu ? t.dialog.close : t.nav.menu}
          </button>
        </nav>
      </div>
      <div id="small-menu" hidden={!menu} className="border-t border-ivory/20 px-5 py-4 lg:hidden">
        <div className="flex flex-col items-start gap-1 text-lg"><button type="button" className="min-h-11 sm:hidden" onClick={() => {setMenu(false); goTo("courses");}}>{t.nav.courses}</button>{items}</div>
      </div>
    </header>
  );
}
