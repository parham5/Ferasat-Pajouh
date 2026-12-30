"use client";

import { useMemo, useState } from "react";
import type { Locale } from "@/content/levels";
import { SITE } from "@/lib/content/site";
import { formatMoney, formatNumber } from "@/lib/format";
import { Icon } from "@/components/ui/kit";
import { FinderActions } from "./forms";

export type PublicCourse = {
  id: string;
  slug: string;
  languageCode: string;
  levelCode: string;
  ageGroup: "CHILDREN" | "TEENAGERS" | "ADULTS";
  format: "PRIVATE" | "GROUP" | "ONLINE" | "IN_PERSON";
  titleFa: string;
  titleEn: string;
  summaryFa: string;
  summaryEn: string;
  durationSessions: number;
  capacity: number;
  tuitionRial: number | null;
  activeClasses?: number;
};

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
const AGES = ["CHILDREN", "TEENAGERS", "ADULTS"] as const;
const FORMATS = ["PRIVATE", "GROUP", "ONLINE", "IN_PERSON"] as const;

export function courseHref(locale: Locale, slug: string) {
  return `${locale === "en" ? "/en" : ""}/courses/${slug}`;
}

export function CourseCard({ locale, course }: { locale: Locale; course: PublicCourse }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  return (
    <article className="card group relative flex flex-col p-4">
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className="badge badge-orange" dir="ltr">
          {course.levelCode}
        </span>
        <span className="badge">{t.courses.languageNames[course.languageCode as "en" | "tr"] ?? course.languageCode}</span>
        <span className="badge">{t.courses.ageNames[course.ageGroup]}</span>
        <span className="badge">{t.courses.formatNames[course.format]}</span>
      </div>
      <h3 className="text-lg font-bold leading-7">
        <a href={courseHref(locale, course.slug)} className="after:absolute after:inset-0 group-hover:text-orange">
          {fa ? course.titleFa : course.titleEn}
        </a>
      </h3>
      <p className="mt-1 line-clamp-2 grow text-sm muted">{fa ? course.summaryFa : course.summaryEn}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs muted rule">
        <span>
          {formatNumber(course.durationSessions, locale)} {t.courses.sessions} · {t.courses.capacity} {formatNumber(course.capacity, locale)}
        </span>
        <span className="font-semibold" style={{ color: "var(--color-turquoise)" }}>
          {course.tuitionRial === null ? t.courses.tuitionPending : formatMoney(course.tuitionRial, locale)}
        </span>
      </div>
    </article>
  );
}

export function CourseCatalog({ locale, courses, initial = {} }: { locale: Locale; courses: PublicCourse[]; initial?: Partial<Record<"language" | "level" | "age" | "format" | "q", string>> }) {
  const t = SITE[locale];
  const [language, setLanguage] = useState(initial.language ?? "");
  const [level, setLevel] = useState(initial.level ?? "");
  const [age, setAge] = useState(initial.age ?? "");
  const [format, setFormat] = useState(initial.format ?? "");
  const [q, setQ] = useState(initial.q ?? "");

  const filtered = useMemo(
    () =>
      courses.filter((c) => {
        if (language && c.languageCode !== language) return false;
        if (level && c.levelCode !== level) return false;
        if (age && c.ageGroup !== age) return false;
        if (format && c.format !== format) return false;
        if (q.trim()) {
          const needle = q.trim().toLowerCase();
          if (!`${c.titleFa} ${c.titleEn} ${c.summaryFa} ${c.summaryEn} ${c.slug}`.toLowerCase().includes(needle)) return false;
        }
        return true;
      }),
    [courses, language, level, age, format, q],
  );

  const reset = () => {
    setLanguage("");
    setLevel("");
    setAge("");
    setFormat("");
    setQ("");
  };

  return (
    <div>
      <div className="card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="block">
          <span className="label">{t.common.search}</span>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.common.search} />
        </label>
        <label className="block">
          <span className="label">{t.courses.filters.language}</span>
          <select className="select" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="">{t.courses.filters.allLanguages}</option>
            <option value="en">{t.courses.languageNames.en}</option>
            <option value="tr">{t.courses.languageNames.tr}</option>
          </select>
        </label>
        <label className="block">
          <span className="label">{t.courses.filters.level}</span>
          <select className="select" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">{t.courses.filters.allLevels}</option>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">{t.courses.filters.age}</span>
          <select className="select" value={age} onChange={(e) => setAge(e.target.value)}>
            <option value="">{t.courses.filters.allAges}</option>
            {AGES.map((a) => (
              <option key={a} value={a}>
                {t.courses.ageNames[a]}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">{t.courses.filters.format}</span>
          <select className="select" value={format} onChange={(e) => setFormat(e.target.value)}>
            <option value="">{t.courses.filters.allFormats}</option>
            {FORMATS.map((f) => (
              <option key={f} value={f}>
                {t.courses.formatNames[f]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold" role="status" aria-live="polite">
          {t.courses.count(filtered.length)}
        </p>
        <div className="flex items-center gap-2">
          <button type="button" className="btn btn-sm btn-outline" onClick={reset}>
            <Icon name="refresh" className="size-3.5" />
            {t.common.reset}
          </button>
          <a className="btn btn-sm" href={`${locale === "en" ? "/en" : ""}/finder`}>
            {t.courses.finderCta}
          </a>
        </div>
      </div>
      {filtered.length === 0 ? (
        <div className="card p-8 text-center muted">{t.courses.empty}</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => (
            <CourseCard key={c.id} locale={locale} course={c} />
          ))}
        </div>
      )}
    </div>
  );
}

export function CourseFinder({ locale, courses }: { locale: Locale; courses: PublicCourse[] }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  const [language, setLanguage] = useState<"en" | "tr">("en");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("A1");
  const [age, setAge] = useState<"any" | (typeof AGES)[number]>("any");
  const [format, setFormat] = useState<"any" | (typeof FORMATS)[number]>("any");

  const matches = useMemo(
    () => courses.filter((c) => c.languageCode === language && c.levelCode === level && (age === "any" || c.ageGroup === age) && (format === "any" || c.format === format)),
    [courses, language, level, age, format],
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
      <aside className="card h-fit space-y-4 p-5">
        <div>
          <span className="label">{t.courses.filters.language}</span>
          <div className="grid grid-cols-2 gap-2">
            {(["en", "tr"] as const).map((code) => (
              <button key={code} type="button" className={`btn btn-sm ${language === code ? "" : "btn-outline"}`} aria-pressed={language === code} onClick={() => setLanguage(code)}>
                {t.courses.languageNames[code]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="label">{t.courses.filters.level}</span>
          <div className="grid grid-cols-6 gap-1" dir="ltr">
            {LEVELS.map((l) => (
              <button key={l} type="button" className={`btn btn-sm px-1 ${level === l ? "btn-dark" : "btn-outline"}`} aria-pressed={level === l} onClick={() => setLevel(l)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="label">{t.courses.filters.age}</span>
          <div className="flex flex-wrap gap-1.5">
            {(["any", ...AGES] as const).map((a) => (
              <button key={a} type="button" className={`btn btn-sm ${age === a ? "btn-dark" : "btn-outline"}`} aria-pressed={age === a} onClick={() => setAge(a)}>
                {a === "any" ? t.forms.any : t.courses.ageNames[a]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="label">{t.courses.filters.format}</span>
          <div className="flex flex-wrap gap-1.5">
            {(["any", ...FORMATS] as const).map((f) => (
              <button key={f} type="button" className={`btn btn-sm ${format === f ? "btn-dark" : "btn-outline"}`} aria-pressed={format === f} onClick={() => setFormat(f)}>
                {f === "any" ? t.forms.any : t.courses.formatNames[f]}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs muted">{t.finder.unsavedNote}</p>
      </aside>
      <section aria-live="polite">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">
            {t.finder.results} <span className="text-sm font-normal muted">({formatNumber(matches.length, locale)})</span>
          </h2>
        </div>
        {matches.length === 0 ? (
          <div className="card p-8 text-center muted">{t.courses.empty}</div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {matches.map((c) => (
              <CourseCard key={c.id} locale={locale} course={c} />
            ))}
          </div>
        )}
        <div className="card-quiet mt-6 space-y-3 p-4">
          <p className="text-sm font-semibold">{fa ? "این انتخاب را برای آموزشگاه بفرستید" : "Send this choice to the academy"}</p>
          <p className="text-sm muted">
            {fa
              ? `زبان ${t.courses.languageNames[language]}، سطح ${level}، گروه ${age === "any" ? "همه" : t.courses.ageNames[age]}، نوع ${format === "any" ? "همه" : t.courses.formatNames[format]}`
              : `${t.courses.languageNames[language]}, level ${level}, ${age === "any" ? "any age group" : t.courses.ageNames[age]}, ${format === "any" ? "any class type" : t.courses.formatNames[format]}`}
          </p>
          <FinderBar locale={locale} summary={`${fa ? "درخواست مشاوره دوره" : "Course consultation"}: ${language.toUpperCase()} ${level} — ${age} — ${format} — ${matches.map((m) => m.slug).join(", ").slice(0, 180)}`} />
        </div>
      </section>
    </div>
  );
}

function FinderBar({ locale, summary }: { locale: Locale; summary: string }) {
  const t = SITE[locale];
  return (
    <div className="space-y-2">
      <FinderActions locale={locale} summary={summary} />
      <a className="link inline-block text-sm" href={`${locale === "en" ? "/en" : ""}/consultation`}>
        {t.courses.consultCta} →
      </a>
    </div>
  );
}
