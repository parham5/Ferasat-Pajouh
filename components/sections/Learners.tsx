"use client";

import { COPY } from "@/content/copy";
import { AGE_GROUPS, CLASS_FORMATS, type AgeGroup } from "@/content/courses";
import type { Locale } from "@/content/levels";
import { goTo, useExperience } from "@/lib/store";

/** Three doorways at three heights. Fills run from sunlit gold to the academy's orange. */
const DOORS: Record<AgeGroup, { height: string; fill: string }> = {
  children: { height: "h-52 md:h-72", fill: "bg-gold" },
  teens: { height: "h-68 md:h-[24rem]", fill: "bg-[#f29a47]" },
  adults: { height: "h-84 md:h-[31rem]", fill: "bg-orange" },
};

export function Learners({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const setFinder = useExperience((s) => s.setFinder);
  return (
    <section aria-labelledby="learners-title" className="relative z-20 bg-ivory">
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <clipPath id="door" clipPathUnits="objectBoundingBox">
          <path d="M0 1V.32C0 .2.12.13.5 0 .88.13 1 .2 1 .32V1z" />
        </clipPath>
      </svg>
      <div className="mx-auto max-w-[96rem] px-5 pt-20 md:px-10 md:pt-32">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.35fr] lg:items-end lg:gap-20">
          <div className="lg:self-start lg:pt-16">
            <h2 id="learners-title" className="display text-[clamp(2.25rem,4.6vw,4.75rem)]">
              {t.learners.title}
            </h2>
            <p className="mt-6 max-w-md text-stone md:text-lg">{t.learners.body}</p>
          </div>
          <div className="grid grid-cols-3 items-end gap-2 border-b-4 border-charcoal md:gap-5">
            {AGE_GROUPS.map((age) => (
              <button
                key={age}
                type="button"
                onClick={() => {
                  setFinder({ age });
                  goTo("courses");
                }}
                className={`group flex flex-col items-center justify-end pb-5 text-center transition-[filter] duration-300 [clip-path:url(#door)] hover:brightness-108 focus-visible:brightness-75 md:pb-9 ${DOORS[age].height} ${DOORS[age].fill}`}
              >
                <span className="display text-[clamp(1.35rem,3.6vw,3.5rem)]">{t.ages[age].range}</span>
                <span className="mt-1 text-sm font-semibold md:text-xl">{t.ages[age].name}</span>
                <span className="mt-1 hidden text-sm underline decoration-2 underline-offset-4 sm:inline">{t.learners.show}</span>
              </button>
            ))}
          </div>
        </div>
        <dl className="mt-6 grid gap-5 md:grid-cols-3 lg:ms-auto lg:w-[55%] lg:gap-5">
          {AGE_GROUPS.map((age) => (
            <div key={age}>
              <dt className="font-semibold md:sr-only">{t.ages[age].name}</dt>
              <dd className="text-[0.95rem] text-stone">{t.ages[age].note}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mx-auto max-w-[96rem] px-5 pb-20 pt-24 md:px-10 md:pb-32 md:pt-36">
        <h3 className="display text-3xl md:text-5xl">{t.learners.formatsTitle}</h3>
        <ul className="mt-10">
          {CLASS_FORMATS.map((format) => (
            <li key={format} className="border-t border-charcoal/25 last:border-b">
              <button
                type="button"
                onClick={() => {
                  setFinder({ format });
                  goTo("courses");
                }}
                className="group grid w-full items-baseline gap-x-10 gap-y-1 py-6 text-start transition-[padding] duration-300 ease-settle hover:ps-4 md:grid-cols-[1fr_1.6fr_auto] md:py-9 md:hover:ps-8"
              >
                <span className="display text-3xl transition-colors group-hover:text-brick md:text-5xl">{t.formats[format].name}</span>
                <span className="text-stone md:text-lg">{t.formats[format].note}</span>
                <span className="font-semibold text-turquoise-deep underline decoration-orange decoration-2 underline-offset-8">{t.learners.show}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
