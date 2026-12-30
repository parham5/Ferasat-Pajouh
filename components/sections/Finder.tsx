"use client";

import { useId } from "react";
import { COPY } from "@/content/copy";
import { AGE_GROUPS, CLASS_FORMATS, findCourses, type AgeGroup, type ClassFormat } from "@/content/courses";
import { LANGUAGES, LEVELS, type Language, type Level, type Locale } from "@/content/levels";
import { useDesk } from "@/lib/desk";
import { useExperience } from "@/lib/store";

type PickerProps<T extends string> = { name: string; label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void };

function Picker<T extends string>({ name, label, value, options, onChange }: PickerProps<T>) {
  const id = useId();
  return (
    <span className="inline-block max-w-full">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select id={id} name={name} value={value} onChange={(event) => onChange(event.target.value as T)} className="inline-select">
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </span>
  );
}

export function Finder({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const { language, level, age, format } = useExperience((s) => s.finder);
  const setFinder = useExperience((s) => s.setFinder);
  const openDialog = useExperience((s) => s.openDialog);
  const kept = useDesk((s) => s.courses);
  const toggle = useDesk((s) => s.toggle);
  const courses = findCourses({ language, level, age, format });
  const { a, b, c, d, e } = t.finder.sentence;

  return (
    <section id="courses" aria-labelledby="courses-title" className="relative z-20 bg-ivory">
      <svg className="crest" viewBox="0 0 1440 140" preserveAspectRatio="none" aria-hidden="true">
        <path fill="currentColor" d="M0 140C40 96 150 74 330 54 480 38 620 22 720 0c100 22 240 38 390 54 180 20 290 42 330 86z" />
      </svg>
      <div className="mx-auto max-w-[96rem] px-5 pb-24 pt-14 md:px-10 md:pb-36 md:pt-20">
        <h2 id="courses-title" tabIndex={-1} className="text-lg font-semibold text-brick md:text-xl">
          {t.finder.title}
        </h2>

        <form onSubmit={(event) => event.preventDefault()} className="display mt-6 max-w-[22ch] text-[clamp(2rem,5vw,5.25rem)] leading-[1.28]! md:max-w-[24ch]">
          {a}{" "}
          <Picker<Language> name="language" label={t.finder.fields.language} value={language} options={LANGUAGES.map((key) => [key, t.languages[key]] as const)} onChange={(value) => setFinder({ language: value })} />{" "}
          {b}{" "}
          <Picker<Level> name="level" label={t.finder.fields.level} value={level} options={LEVELS.map((key) => [key, key] as const)} onChange={(value) => setFinder({ level: value })} />{" "}
          {c}{" "}
          <Picker<AgeGroup | "any">
            name="age"
            label={t.finder.fields.age}
            value={age}
            options={[["any", t.finder.anyAge] as const, ...AGE_GROUPS.map((key) => [key, locale === "en" ? t.ages[key].name.toLowerCase() : t.ages[key].name] as const)]}
            onChange={(value) => setFinder({ age: value })}
          />{" "}
          {d}{" "}
          <Picker<ClassFormat | "any">
            name="format"
            label={t.finder.fields.format}
            value={format}
            options={[["any", t.finder.anyFormat] as const, ...CLASS_FORMATS.map((key) => [key, locale === "en" ? `${t.formats[key].name.toLowerCase()} classes` : t.formats[key].name] as const)]}
            onChange={(value) => setFinder({ format: value })}
          />
          {e}
        </form>

        <p className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>{t.finder.unsure}</span>
          <button type="button" className="thread min-h-11 font-semibold text-turquoise-deep" onClick={() => openDialog("placement")}>
            {t.finder.placement}
          </button>
        </p>

        <div className="mt-14 grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(16rem,1fr)_2.4fr]">
          <div>
            <p className="display text-3xl md:text-4xl">
              {t.languages[language]} <span lang="en">{level}</span>
            </p>
            <p className="mt-3 max-w-sm text-stone">
              <strong className="block font-semibold text-charcoal">{t.levels[level].name}</strong>
              {t.levels[level].can}
            </p>
            <p role="status" data-testid="course-count" className="mt-6 font-semibold text-turquoise-deep">
              {t.finder.count(courses.length)}
            </p>
          </div>

          {courses.length > 0 ? (
            <div>
              <ul className="border-t-2 border-charcoal">
                {courses.map((course) => {
                  const onDesk = kept.includes(course.id);
                  return (
                    <li key={course.id} data-testid="course" className="grid grid-cols-[1fr_auto] items-center gap-x-6 border-b border-charcoal/20 py-4 md:grid-cols-[11rem_1fr_auto]">
                      <p className="text-xl font-semibold">
                        {t.ages[course.age].name}
                        <span className="ms-3 text-base font-normal text-stone">{t.ages[course.age].range}</span>
                      </p>
                      <p className="text-stone max-md:row-start-2">
                        <span className="font-semibold text-charcoal">{t.formats[course.format].name}</span>
                        <span className="hidden xl:inline">{" · "}{t.formats[course.format].note}</span>
                      </p>
                      <button
                        type="button"
                        aria-pressed={onDesk}
                        onClick={() => toggle(course.id)}
                        className="min-h-11 border-b-2 border-orange px-1 font-semibold transition-colors hover:bg-gold/40 aria-pressed:border-turquoise aria-pressed:text-turquoise-deep max-md:row-span-2"
                      >
                        {onDesk ? t.finder.kept : t.finder.keep}
                        <span className="sr-only">
                          {["", t.languages[course.language], course.level, t.ages[course.age].name, t.formats[course.format].name].join(" ")}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-5 text-sm text-stone">{t.finder.note}</p>
            </div>
          ) : (
            <div className="border-t-2 border-charcoal pt-8">
              <p className="max-w-lg text-xl">{t.finder.empty}</p>
              <button type="button" className="action mt-6" onClick={() => setFinder({ age: "any", format: "any" })}>
                {t.finder.reset}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
