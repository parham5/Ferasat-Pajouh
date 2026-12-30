"use client";

import { CONTACT } from "@/content/academy";
import { COPY } from "@/content/copy";
import type { Locale } from "@/content/levels";
import { goTo, travelTo, useExperience } from "@/lib/store";

export function Contact({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const openDialog = useExperience((s) => s.openDialog);
  const details = [
    CONTACT.phone && { name: t.contact.phone, value: <a className="thread" dir="ltr" href={`tel:${CONTACT.phone.replace(/[^+\d]/g, "")}`}>{CONTACT.phone}</a> },
    CONTACT.email && { name: t.contact.email, value: <a className="thread" dir="ltr" href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a> },
    CONTACT.address && { name: t.contact.address, value: CONTACT.address[locale] },
    CONTACT.hours && { name: t.contact.hours, value: CONTACT.hours[locale] },
  ].filter((detail) => !!detail);

  return (
    <footer id="contact" className="relative z-20 bg-charcoal text-ivory">
      <div className="mx-auto max-w-[96rem] px-5 pb-8 pt-20 md:px-10 md:pt-32">
        <h2 id="contact-title" className="display text-[clamp(2.25rem,6.4vw,7rem)]">
          {t.contact.title}
        </h2>
        {details.length > 0 ? (
          <dl className="mt-10 grid gap-8 md:grid-cols-4">
            {details.map((detail) => (
              <div key={detail.name}>
                <dt className="text-gold">{detail.name}</dt>
                <dd className="mt-1 text-lg">{detail.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-8 max-w-xl text-ivory/80 md:text-lg">{t.contact.pending}</p>
        )}
        <div className="mt-10 flex flex-wrap items-center gap-x-9 gap-y-3">
          <button type="button" className="action" onClick={() => goTo("courses")}>
            {t.finder.title}
          </button>
          <button type="button" className="thread min-h-11" onClick={() => openDialog("desk")}>
            {t.nav.desk}
          </button>
          <button type="button" className="thread min-h-11" onClick={() => travelTo(0, false)}>
            {t.contact.again}
          </button>
        </div>
        <div className="mt-20 flex flex-wrap justify-between gap-x-10 gap-y-2 border-t border-ivory/20 pt-6 text-sm text-ivory/70">
          <p>{COPY.fa.academy}</p>
          <p lang="en">{COPY.en.academy}</p>
          <a className="thread" href="https://polyhaven.com/license" rel="noreferrer">
            {t.contact.credits}
          </a>
        </div>
      </div>
    </footer>
  );
}
