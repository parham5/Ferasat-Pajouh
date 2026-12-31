"use client";

import { useState } from "react";
import { COPY, registrationCopy } from "@/content/copy";
import { courseFromId } from "@/content/courses";
import { LANGUAGES, LEVELS, type Language, type Level, type Locale } from "@/content/levels";
import { useDesk } from "@/lib/desk";
import { saveSetting } from "@/lib/graphics";
import { goTo, useExperience, type GraphicsSetting } from "@/lib/store";
import { Sheet } from "./Sheet";

const SETTINGS: readonly GraphicsSetting[] = ["auto", "light", "standard", "cinematic"];

export function Dialogs({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const dialog = useExperience((s) => s.dialog);
  const openDialog = useExperience((s) => s.openDialog);
  const close = () => openDialog(null);
  return (
    <>
      <Sheet open={dialog === "placement"} title={t.placement.title} closeLabel={t.dialog.close} onClose={close}>
        <Placement locale={locale} />
      </Sheet>
      <Sheet open={dialog === "desk"} title={t.desk.title} closeLabel={t.dialog.close} onClose={close}>
        <Desk locale={locale} />
      </Sheet>
      <Sheet open={dialog === "graphics"} title={t.graphics.title} closeLabel={t.dialog.close} onClose={close}>
        <Graphics locale={locale} />
      </Sheet>
    </>
  );
}

function useShowCourses() {
  const setFinder = useExperience((s) => s.setFinder);
  const openDialog = useExperience((s) => s.openDialog);
  return (patch?: Parameters<typeof setFinder>[0]) => {
    if (patch) setFinder(patch);
    openDialog(null);
    // Wait for the dialog to hand focus back before moving it to the finder.
    window.setTimeout(() => goTo("courses"), 0);
  };
}

function Placement({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const setPlacement = useDesk((s) => s.setPlacement);
  const show = useShowCourses();
  const [language, setLanguage] = useState<Language>(useExperience.getState().finder.language);
  const [step, setStep] = useState(-1);
  const [result, setResult] = useState<Level | null>(null);

  const finish = (level: Level) => {
    setResult(level);
    setPlacement({ language, level });
  };

  if (result) {
    return (
      <div className="mt-6" role="status">
        <p>{t.placement.result}</p>
        <p className="display mt-2 text-5xl text-turquoise-deep" data-testid="placement-result">
          {t.languages[language]} <span lang="en">{result}</span>
        </p>
        <p className="mt-4 text-stone">{t.placement.resultNote}</p>
        <div className="mt-8 flex flex-wrap items-center gap-6">
          <button type="button" className="action" onClick={() => show({ language, level: result, age: "any", format: "any" })}>
            {t.placement.see}
          </button>
          <button
            type="button"
            className="thread min-h-11"
            onClick={() => {
              setResult(null);
              setStep(-1);
            }}
          >
            {t.placement.again}
          </button>
        </div>
      </div>
    );
  }

  if (step < 0) {
    return (
      <div className="mt-4">
        <p className="text-stone">{t.placement.body}</p>
        <fieldset className="mt-6">
          <legend className="font-semibold">{t.placement.language}</legend>
          <div className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
            {LANGUAGES.map((key) => (
              <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="radio" name="placement-language" className="size-5 accent-orange" checked={language === key} onChange={() => setLanguage(key)} />
                {t.languages[key]}
              </label>
            ))}
          </div>
        </fieldset>
        <button type="button" className="action mt-8" onClick={() => setStep(0)}>
          {t.placement.start}
        </button>
      </div>
    );
  }

  const level = LEVELS[step];
  return (
    <div className="mt-6">
      <div className="grid grid-cols-6 gap-1" aria-hidden="true">
        {LEVELS.map((key, i) => (
          <span key={key} className={`h-1.5 ${i <= step ? "bg-orange" : "bg-charcoal/15"}`} />
        ))}
      </div>
      <div aria-live="polite">
        <p className="mt-5 text-sm text-stone">{t.placement.question(step + 1)}</p>
        <p className="mt-2 min-h-24 text-2xl font-semibold leading-snug">{t.placement.statements[level]}</p>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button type="button" className="action" onClick={() => (step === LEVELS.length - 1 ? finish("C2") : setStep(step + 1))}>
          {t.placement.yes}
        </button>
        <button type="button" className="min-h-12 border-2 border-charcoal px-6 font-semibold transition-colors hover:bg-charcoal hover:text-ivory" onClick={() => finish(level)}>
          {t.placement.no}
        </button>
        {step > 0 && (
          <button type="button" className="thread min-h-11" onClick={() => setStep(step - 1)}>
            {t.placement.back}
          </button>
        )}
      </div>
    </div>
  );
}

function Desk({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const { courses, placement, toggle } = useDesk();
  const openDialog = useExperience((s) => s.openDialog);
  const show = useShowCourses();
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const kept = courses.map(courseFromId).filter((course) => course !== null);
  const describe = (course: (typeof kept)[number]) =>
    `${t.languages[course.language]} ${course.level}, ${t.ages[course.age].name}, ${t.formats[course.format].name}`;

  return (
    <div className="mt-2">
      <p className="text-stone">{t.desk.body}</p>

      <h3 className="mt-7 font-semibold">{t.desk.level}</h3>
      {placement ? (
        <p className="display mt-1 text-3xl text-turquoise-deep">
          {t.languages[placement.language]} <span lang="en">{placement.level}</span>
        </p>
      ) : (
        <p className="mt-1 text-stone">{t.desk.noLevel}</p>
      )}
      <button type="button" className="thread min-h-11 font-semibold text-turquoise-deep" onClick={() => openDialog("placement")}>
        {t.desk.takeTest}
      </button>

      <h3 className="mt-7 font-semibold">{t.desk.courses}</h3>
      {kept.length === 0 ? (
        <>
          <p className="mt-1 text-stone">{t.desk.empty}</p>
          <button type="button" className="action mt-5" onClick={() => show()}>
            {t.desk.find}
          </button>
        </>
      ) : (
        <>
          <ul className="mt-2 border-t border-charcoal/25">
            {kept.map((course) => (
              <li key={course.id} data-testid="desk-course" className="flex flex-wrap items-center justify-between gap-x-6 border-b border-charcoal/25 py-2">
                <span>{describe(course)}</span>
                <span className="flex gap-5">
                  <button type="button" className="thread min-h-11" onClick={() => show({ language: course.language, level: course.level, age: course.age, format: course.format })}>
                    {t.desk.open}
                  </button>
                  <button type="button" className="thread min-h-11 text-brick" onClick={() => toggle(course.id)}>
                    {t.desk.remove}
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <a className="action mt-6" href={locale==="fa"?"/student/requests":"/en/student/requests"}>
            {registrationCopy.desk[locale]}
          </a>
          <button
            type="button"
            className="action mt-6"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(kept.map(describe).join("\n"));
                setCopied("done");
              } catch {
                setCopied("failed");
              }
            }}
          >
            {copied === "done" ? t.desk.copied : t.desk.copy}
          </button>
          {copied === "failed" && (
            <p role="alert" className="mt-3 text-brick">
              {t.desk.copyFailed}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Graphics({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const graphics = useExperience((s) => s.graphics);
  const setGraphics = useExperience((s) => s.setGraphics);
  const resolved = useExperience((s) => s.resolved);
  return (
    <fieldset className="mt-2">
      <legend className="text-stone">{t.graphics.body}</legend>
      <div className="mt-5 border-t border-charcoal/25">
        {SETTINGS.map((setting) => (
          <label key={setting} className="flex cursor-pointer items-start gap-4 border-b border-charcoal/25 py-4 transition-colors hover:bg-gold/25">
            <input
              type="radio"
              name="graphics"
              value={setting}
              className="mt-1.5 size-5 shrink-0 accent-orange"
              checked={graphics === setting}
              onChange={() => {
                saveSetting(setting);
                setGraphics(setting);
              }}
            />
            <span>
              <span className="block text-lg font-semibold">{t.graphics.options[setting].name}</span>
              <span className="text-stone">{t.graphics.options[setting].note}</span>
            </span>
          </label>
        ))}
      </div>
      {resolved && (
        <p role="status" className="mt-5 font-semibold text-turquoise-deep">
          {t.graphics.now[resolved]}
        </p>
      )}
    </fieldset>
  );
}
