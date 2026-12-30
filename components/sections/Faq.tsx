import { COPY } from "@/content/copy";
import type { Locale } from "@/content/levels";

export function Faq({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  return (
    <section aria-labelledby="faq-title" className="relative z-20 bg-[#7d4229] text-ivory">
      <div className="mx-auto grid max-w-[96rem] gap-10 px-5 py-20 md:px-10 md:py-32 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
        <h2 id="faq-title" className="display text-[clamp(2.25rem,4.6vw,4.75rem)] lg:sticky lg:top-28 lg:self-start">
          {t.faq.title}
        </h2>
        <div>
          {t.faq.items.map((item, i) => (
            <details key={item.q} name="faq" open={i === 0} className="group border-t border-ivory/40 last:border-b">
              <summary className="flex min-h-14 items-center justify-between gap-6 py-5 text-lg font-semibold hover:text-gold md:text-2xl">
                {item.q}
                <svg viewBox="0 0 20 20" className="size-5 shrink-0 fill-none stroke-current stroke-2 transition-transform duration-300 group-open:rotate-180" aria-hidden="true">
                  <path d="M3 13c0-3 3-5 7-8 4 3 7 5 7 8" transform="rotate(180 10 10)" />
                </svg>
              </summary>
              <p className="max-w-2xl pb-7 text-ivory/90 md:text-lg">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
