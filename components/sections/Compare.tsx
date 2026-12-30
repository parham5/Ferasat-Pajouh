"use client";

import { COPY } from "@/content/copy";
import { LANGUAGES, WORDS, type Locale } from "@/content/levels";
import { goTo, useExperience } from "@/lib/store";

export function Compare({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const setFinder = useExperience((s) => s.setFinder);
  return (
    <section aria-labelledby="compare-title" className="relative z-20 bg-turquoise-deep text-ivory">
      <div className="mx-auto max-w-[96rem] px-5 py-20 md:px-10 md:py-32">
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <h2 id="compare-title" className="display text-[clamp(2.25rem,5vw,5rem)]">
            {t.compare.title}
          </h2>
          <p className="max-w-md text-ivory/85 md:text-lg">{t.compare.body}</p>
        </div>

        <table className="mt-14 w-full table-fixed border-collapse text-start md:mt-20">
          <thead>
            <tr className="align-bottom">
              <td className="hidden w-[16%] md:table-cell" />
              {LANGUAGES.map((language) => (
                <th key={language} scope="col" className="pb-6 pe-3 text-start font-normal md:pe-8">
                  <span lang={language} dir={language === "fa" ? "rtl" : "ltr"} className="block text-start text-[clamp(1.5rem,4.4vw,4.25rem)] font-bold leading-tight text-gold">
                    <span className="block" style={{ textAlign: locale === "fa" ? "right" : "left" }}>
                      {WORDS.A1[language]}
                    </span>
                  </span>
                  <span className="mt-2 block text-sm font-semibold md:text-lg">{t.languages[language]}</span>
                </th>
              ))}
            </tr>
          </thead>
          {t.compare.rows.map((row) => (
            <tbody key={row.name} className="border-t border-ivory/30">
              <tr className="md:hidden">
                <th scope="rowgroup" colSpan={3} className="pt-4 text-start text-sm font-semibold text-gold">
                  {row.name}
                </th>
              </tr>
              <tr className="align-top">
                <th scope="row" className="hidden py-6 pe-6 text-start font-semibold text-gold md:table-cell">
                  {row.name}
                </th>
                {LANGUAGES.map((language) => (
                  <td key={language} className="pb-5 pe-3 pt-1 text-[0.9rem] leading-relaxed md:py-6 md:pe-8 md:text-lg">
                    {row[language]}
                  </td>
                ))}
              </tr>
            </tbody>
          ))}
          <tbody className="border-t border-ivory/30">
            <tr>
              <td className="hidden md:table-cell" />
              {LANGUAGES.map((language) => (
                <td key={language} className="pe-3 pt-5 align-top md:pe-8">
                  <button
                    type="button"
                    className="thread min-h-11 text-start text-[0.9rem] font-semibold text-gold md:text-lg"
                    onClick={() => {
                      setFinder({ language });
                      goTo("courses");
                    }}
                  >
                    {t.compare.action(t.languages[language])}
                  </button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
