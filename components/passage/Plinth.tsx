"use client";

import { useState } from "react";
import { COPY } from "@/content/copy";
import { LANGUAGES, LEVELS, WORDS, type Locale } from "@/content/levels";
import { goTo, travelTo, useExperience } from "@/lib/store";
import { SpeakButton } from "../ui/SpeakButton";

/** The threshold stone under the picture: where you are, what you can choose, and the way out. */
export function Plinth({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const stop = useExperience((s) => s.stop);
  const niche = useExperience((s) => s.niche);
  const chooseNiche = useExperience((s) => s.chooseNiche);
  const [notice, setNotice] = useState("");
  const level = stop >= 1 && stop <= 6 ? LEVELS[stop - 1] : null;
  const chosenHere = niche && niche.level === level;

  const rail = [t.passage.start, ...LEVELS, t.passage.end];
  return (
    <div className="relative z-10 flex h-(--plinth) shrink-0 flex-col bg-charcoal text-ivory">
      <nav aria-label={t.passage.rail} className="grid grid-cols-8 gap-px">
        {rail.map((label, i) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            aria-current={i === stop ? "step" : undefined}
            onClick={() => travelTo(i)}
            className="group flex h-9 flex-col text-xs text-ivory/75 hover:text-ivory aria-[current=step]:text-orange md:text-sm"
          >
            <span className={`h-1 w-full transition-colors duration-500 ${i <= stop ? "bg-orange" : "bg-ivory/25 group-hover:bg-gold"}`} />
            <span className="grid grow place-items-center font-medium">
              {i === 0 || i === 7 ? <span className="hidden sm:inline">{label}</span> : label}
              {(i === 0 || i === 7) && <span className="size-2 rotate-45 border border-current sm:hidden" />}
            </span>
          </button>
        ))}
      </nav>

      <div className="flex min-h-0 grow flex-col justify-center gap-x-10 gap-y-2 px-5 pb-3 md:flex-row md:items-center md:justify-between md:px-10">
        {stop === 0 && (
          <>
            <p className="max-w-xl text-ivory/85">{t.intro}</p>
            <div className="flex shrink-0 items-center gap-6">
              <button type="button" className="action" onClick={() => goTo("courses")}>
                {t.passage.skip}
              </button>
              <button type="button" className="thread min-h-11" onClick={() => travelTo(1)}>
                {t.passage.scroll}
              </button>
            </div>
          </>
        )}

        {level && (
          <>
            <div className="min-w-0 md:max-w-sm">
              <p className="flex items-baseline gap-3 font-semibold md:text-xl">
                <span lang="en" className="text-gold">{level}</span>
                {t.levels[level].name}
              </p>
              <p className="truncate text-sm text-ivory/75 md:whitespace-normal" aria-live="polite">
                {notice || (chosenHere ? t.passage.chosen(t.languages[niche.language], level) : t.levels[level].can)}
              </p>
            </div>
            <ul className="grid grid-cols-3 gap-2 md:flex md:gap-6" title={t.passage.hint}>
              {LANGUAGES.map((language) => {
                const word = WORDS[level][language];
                const active = chosenHere && niche.language === language;
                return (
                  <li key={language} className="flex min-w-0 items-center">
                    <button
                      type="button"
                      aria-pressed={Boolean(active)}
                      aria-label={t.passage.choose(t.languages[language], level)}
                      onClick={() => {
                        setNotice("");
                        chooseNiche(language, level);
                      }}
                      className="min-h-11 min-w-0 border-b-2 border-ivory/30 text-start transition-colors hover:border-gold aria-pressed:border-orange aria-pressed:text-gold"
                    >
                      <span className="block truncate text-xs text-ivory/70">{t.languages[language]}</span>
                      <span lang={language} dir={language === "fa" ? "rtl" : "ltr"} className="block text-[0.95rem] font-semibold leading-6 md:text-lg">
                        {word}
                      </span>
                    </button>
                    <SpeakButton word={word} language={language} locale={locale} onNotice={setNotice} />
                  </li>
                );
              })}
            </ul>
            <button type="button" className={`${chosenHere ? "action" : "thread"} min-h-11 shrink-0 self-start whitespace-nowrap max-md:min-h-9 max-md:py-1 md:self-center`} onClick={() => goTo("courses")}>
              {chosenHere ? t.passage.openFinder : t.passage.skip}
            </button>
          </>
        )}

        {stop === 7 && (
          <>
            <div>
              <p className="font-semibold md:text-xl">{t.passage.court}</p>
              <p className="text-ivory/80">{t.passage.courtBody}</p>
            </div>
            <button type="button" className="action self-start md:self-center" onClick={() => goTo("courses")}>
              {t.passage.openFinder}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
