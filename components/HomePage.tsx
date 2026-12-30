import { COPY } from "@/content/copy";
import type { Locale } from "@/content/levels";
import { Journey } from "./passage/Journey";
import { Compare } from "./sections/Compare";
import { Contact } from "./sections/Contact";
import { Faq } from "./sections/Faq";
import { Finder } from "./sections/Finder";
import { Learners } from "./sections/Learners";
import { Dialogs } from "./ui/Dialogs";
import { Header } from "./ui/Header";

export function HomePage({ locale }: { locale: Locale }) {
  return (
    <>
      <a href="#courses" className="action fixed start-4 top-4 z-50 -translate-y-24 focus:translate-y-0">
        {COPY[locale].nav.skipLink}
      </a>
      <Header locale={locale} />
      <main>
        {/* The finder shares a wrapper with the passage so it can rise over the pinned courtyard. */}
        <div className="relative">
          <Journey locale={locale} />
          <Finder locale={locale} />
        </div>
        <Compare locale={locale} />
        <Learners locale={locale} />
        <Faq locale={locale} />
      </main>
      <Contact locale={locale} />
      <Dialogs locale={locale} />
    </>
  );
}
