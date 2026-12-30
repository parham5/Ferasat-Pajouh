"use client";

import { useState } from "react";
import type { Locale } from "@/content/levels";
import { apiPost } from "@/lib/client/api";
import { Icon } from "@/components/ui/kit";
import { portalHref } from "@/components/site/paths";
import { FlashBar, dateText, numText, useAct, type Rec } from "../ui";
import { ONBOARDING_STEPS, type OnboardingStepId } from "@/lib/services/student-dashboard";

const STEP_META: Record<OnboardingStepId, { icon: string; fa: string; en: string; leadFa: string; leadEn: string }> = {
  profile: { icon: "avatar", fa: "مشخصات شما", en: "Your profile", leadFa: "نام، گروه سنی و در صورت نیاز مشخصات سرپرست را کامل کنید.", leadEn: "Complete your name, age group and guardian details if needed." },
  enrollment: { icon: "book", fa: "وضعیت ثبت‌نام", en: "Enrollment status", leadFa: "ببینید در کدام کلاس‌ها ثبت‌نام شده‌اید یا درخواست ثبت‌نام بدهید.", leadEn: "See which classes you are enrolled in or request registration." },
  schedule: { icon: "calendar", fa: "برنامهٔ کلاس‌ها", en: "Class schedule", leadFa: "جلسه‌های پیش روی خود را در یک نگاه ببینید.", leadEn: "See your upcoming sessions at a glance." },
  learning: { icon: "task", fa: "تکالیف و آزمون‌ها", en: "Homework & exams", leadFa: "محل تحویل تکالیف، دیدن بازخورد مدرس و شرکت در آزمون‌ها.", leadEn: "Where to submit homework, read teacher feedback and take exams." },
  dashboard: { icon: "home", fa: "داشبورد شخصی", en: "Your dashboard", leadFa: "ویجت‌های داشبورد را ببینید و آن‌ها را دلخواه بچینید.", leadEn: "Meet the dashboard widgets and arrange them your way." },
  preferences: { icon: "gear", fa: "ترجیحات", en: "Preferences", leadFa: "زبان، پوسته و اعلان‌ها را متناسب با خود تنظیم کنید.", leadEn: "Set the language, theme and notifications you prefer." },
};

const FIELD_LABELS: Record<string, [string, string]> = {
  firstName: ["نام", "First name"],
  lastName: ["نام خانوادگی", "Last name"],
  mobile: ["شمارهٔ همراه", "Mobile number"],
  ageGroup: ["گروه سنی", "Age group"],
  guardian: ["مشخصات سرپرست", "Guardian details"],
};

/**
 * Guided, resumable onboarding. Each step is stored on the student profile,
 * so a reload or a new sign-in continues at the first unfinished step.
 */
export function StudentOnboarding({
  locale,
  data,
  busy,
  onSkipAll,
  onFinish,
  onProgress,
}: {
  locale: Locale;
  data: Rec;
  busy: boolean;
  onSkipAll: () => void;
  onFinish: () => void;
  onProgress: () => void;
}) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const act = useAct();
  const completed: OnboardingStepId[] = data.profile?.onboarding?.completedSteps ?? [];
  const skippedSteps: OnboardingStepId[] = data.profile?.onboarding?.skippedSteps ?? [];
  const firstOpen = ONBOARDING_STEPS.findIndex((s) => !completed.includes(s));
  const [index, setIndex] = useState(firstOpen === -1 ? ONBOARDING_STEPS.length - 1 : firstOpen);
  const step = ONBOARDING_STEPS[index];
  const meta = STEP_META[step];
  const isLast = index === ONBOARDING_STEPS.length - 1;
  const allDone = ONBOARDING_STEPS.every((s) => completed.includes(s));

  const markStep = async (skipped: boolean) => {
    const ok = await act.run(() => apiPost("student/onboarding", { action: "step", step, skipped }));
    if (!ok) return;
    onProgress();
    if (!isLast) setIndex(index + 1);
  };

  const body = () => {
    switch (step) {
      case "profile": {
        const missing: string[] = data.profile?.missingProfileFields ?? [];
        return (
          <div className="space-y-3 text-sm">
            <p>{T("مشخصات شما در پرتال نمایش داده می‌شود و برای هماهنگی آموزشگاه استفاده می‌شود.", "Your details appear in the portal and help the academy coordinate with you.")}</p>
            {missing.length === 0 ? (
              <p className="card-quiet flex items-center gap-2 p-3">
                <Icon name="shield" className="size-4 text-orange" />
                {T("مشخصات شما کامل است.", "Your profile is complete.")}
              </p>
            ) : (
              <div className="card-quiet p-3">
                <p className="font-semibold">{T("موارد تکمیل‌نشده:", "Still to complete:")}</p>
                <ul className="mt-1 list-disc space-y-1 ps-5">
                  {missing.map((f) => (
                    <li key={f}>{T(FIELD_LABELS[f]?.[0] ?? f, FIELD_LABELS[f]?.[1] ?? f)}</li>
                  ))}
                </ul>
              </div>
            )}
            <a className="btn btn-sm btn-outline" href={portalHref(locale, "STUDENT", "settings")}>
              <Icon name="edit" className="size-4" />
              {T("رفتن به تنظیمات", "Open settings")}
            </a>
          </div>
        );
      }
      case "enrollment": {
        const active = (data.enrollments ?? []).filter((e: Rec) => e.status === "ACTIVE");
        return (
          <div className="space-y-3 text-sm">
            {active.length > 0 ? (
              <>
                <p>{T(`${numText(active.length, locale)} کلاس فعال دارید:`, `You have ${active.length} active class(es):`)}</p>
                <ul className="space-y-1.5">
                  {active.map((e: Rec) => (
                    <li key={e.id} className="card-quiet p-3">
                      <span className="block font-semibold">{locale === "fa" ? e.class?.course?.titleFa : e.class?.course?.titleEn}</span>
                      <span className="text-xs muted">{e.class?.code}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="card-quiet p-3">
                {T("هنوز در کلاسی ثبت‌نام نشده‌اید. از بخش «درخواست‌ها» می‌توانید درخواست ثبت‌نام در دوره ثبت کنید؛ آموزشگاه کلاس مناسب را تعیین می‌کند.", "You are not enrolled in a class yet. From Requests you can ask to register for a course; the academy assigns a suitable class.")}
              </p>
            )}
            <a className="btn btn-sm btn-outline" href={portalHref(locale, "STUDENT", active.length ? "classes" : "requests")}>
              <Icon name="book" className="size-4" />
              {active.length ? T("دیدن کلاس‌ها", "View classes") : T("ثبت درخواست ثبت‌نام", "Request registration")}
            </a>
          </div>
        );
      }
      case "schedule": {
        const next = data.upcomingSessions?.[0];
        return (
          <div className="space-y-3 text-sm">
            <p>{T("برنامهٔ هفتگی همهٔ جلسه‌های کلاس‌های شما را نشان می‌دهد. جلسه‌های آنلاین دکمهٔ ورود جداگانه دارند.", "The weekly schedule shows every session of your classes. Online sessions have their own join button.")}</p>
            {next ? (
              <p className="card-quiet p-3">
                {T("جلسهٔ بعدی: ", "Next session: ")}
                <b>{locale === "fa" ? next.class?.course?.titleFa : next.class?.course?.titleEn}</b> · {dateText(next.startsAt, locale, true)}
              </p>
            ) : (
              <p className="card-quiet p-3">{T("جلسهٔ برنامه‌ریزی‌شده‌ای ندارید.", "You have no scheduled sessions.")}</p>
            )}
            <a className="btn btn-sm btn-outline" href={portalHref(locale, "STUDENT", "schedule")}>
              <Icon name="calendar" className="size-4" />
              {T("دیدن برنامهٔ هفتگی", "View schedule")}
            </a>
          </div>
        );
      }
      case "learning":
        return (
          <div className="space-y-3 text-sm">
            <p>{T("تکالیف را از بخش «تکالیف» تحویل دهید و بازخورد مدرس و نمره را همان‌جا ببینید. آزمون‌ها در بخش «آزمون‌ها» هستند و پاسخ‌ها در حین آزمون ذخیره می‌شوند.", "Submit homework from Assignments and read teacher feedback and grades there. Exams live under Exams and save your answers while you work.")}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="card-quiet p-3">
                <p className="text-xs muted">{T("تکالیف باز", "Open assignments")}</p>
                <p className="text-lg font-bold">{numText(data.pendingCount ?? 0, locale)}</p>
              </div>
              <div className="card-quiet p-3">
                <p className="text-xs muted">{T("آزمون‌های در دسترس", "Available exams")}</p>
                <p className="text-lg font-bold">{numText(data.exams?.length ?? 0, locale)}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <a className="btn btn-sm btn-outline" href={portalHref(locale, "STUDENT", "assignments")}>
                <Icon name="task" className="size-4" />
                {T("تکالیف", "Assignments")}
              </a>
              <a className="btn btn-sm btn-outline" href={portalHref(locale, "STUDENT", "exams")}>
                <Icon name="exam" className="size-4" />
                {T("آزمون‌ها", "Exams")}
              </a>
            </div>
          </div>
        );
      case "dashboard":
        return (
          <div className="space-y-3 text-sm">
            <p>{T("داشبورد خلاصه‌ای از کلاس‌ها، تکالیف، آزمون‌ها، نمرات، پیشرفت سطح و مهارت‌های شماست. همهٔ اعداد از داده‌های واقعی پروندهٔ شما می‌آیند.", "The dashboard summarises your classes, homework, exams, grades, level progress and skills. Every number comes from your real student record.")}</p>
            <p>{T("با دکمهٔ «شخصی‌سازی داشبورد» می‌توانید ویجت‌ها را جابه‌جا یا پنهان کنید. چیدمان شما برای ورودهای بعدی ذخیره می‌شود.", "With Customise dashboard you can reorder or hide widgets. Your layout is saved for your next sign-in.")}</p>
          </div>
        );
      case "preferences":
        return (
          <div className="space-y-3 text-sm">
            <p>{T("زبان فارسی یا انگلیسی، پوستهٔ نمایش و اعلان‌های درون‌برنامه‌ای را از تنظیمات تغییر دهید. اعلان مرورگر فقط در مرورگرهایی نمایش داده می‌شود که از آن پشتیبانی کنند.", "Change Persian or English, the display theme and in-app notifications in Settings. Browser notifications appear only in browsers that support them.")}</p>
            <a className="btn btn-sm btn-outline" href={portalHref(locale, "STUDENT", "settings")}>
              <Icon name="gear" className="size-4" />
              {T("باز کردن تنظیمات", "Open settings")}
            </a>
          </div>
        );
    }
  };

  return (
    <section className="card mb-5 overflow-hidden" aria-labelledby="onboarding-title" data-onboarding>
      <div className="border-b p-4" style={{ borderColor: "var(--line)" }}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="eyebrow">{T("راهنمای شروع", "Getting started")}</p>
            <h2 id="onboarding-title" className="mt-1 text-lg font-bold">
              {T("به فراست‌پژوه خوش آمدید", "Welcome to Ferasat Pajouh")}
            </h2>
            <p className="mt-1 text-sm muted">
              {T(`گام ${numText(index + 1, locale)} از ${numText(ONBOARDING_STEPS.length, locale)}`, `Step ${index + 1} of ${ONBOARDING_STEPS.length}`)}
            </p>
          </div>
          <button type="button" className="link text-sm" disabled={busy || act.busy} onClick={onSkipAll}>
            {T("رد کردن راهنما", "Skip the guide")}
          </button>
        </div>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full" style={{ background: "var(--panel-2)" }} role="progressbar" aria-valuemin={0} aria-valuemax={ONBOARDING_STEPS.length} aria-valuenow={completed.length} aria-label={T("پیشرفت راهنمای شروع", "Onboarding progress")}>
          <div className="h-full rounded-full bg-[var(--color-orange)]" style={{ width: `${(completed.length / ONBOARDING_STEPS.length) * 100}%` }} />
        </div>
        <ol className="mt-3 flex flex-wrap gap-1.5" aria-label={T("گام‌های راهنما", "Onboarding steps")}>
          {ONBOARDING_STEPS.map((s, i) => {
            const done = completed.includes(s);
            const skipped = skippedSteps.includes(s);
            const current = i === index;
            return (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-current={current ? "step" : undefined}
                  className={`flex items-center gap-1 rounded border px-2 py-1 text-xs ${current ? "border-[var(--color-orange)] bg-[var(--color-orange)]/15 font-bold" : "muted"}`}
                  style={{ borderColor: current ? undefined : "var(--line)" }}
                >
                  {done ? <Icon name={skipped ? "arrow" : "shield"} className="size-3.5 text-orange" /> : <span aria-hidden="true">{numText(i + 1, locale)}</span>}
                  {T(STEP_META[s].fa, STEP_META[s].en)}
                  {skipped && <span className="sr-only">{T("(رد شده)", "(skipped)")}</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="p-4">
        <FlashBar act={act} locale={locale} />
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange">
            <Icon name={meta.icon} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold">{T(meta.fa, meta.en)}</h3>
            <p className="mt-0.5 text-sm muted">{T(meta.leadFa, meta.leadEn)}</p>
            <div className="mt-3">{body()}</div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4" style={{ borderColor: "var(--line)" }}>
          {index > 0 && (
            <button type="button" className="btn btn-sm btn-outline" disabled={act.busy || busy} onClick={() => setIndex(index - 1)}>
              {T("مرحلهٔ قبل", "Back")}
            </button>
          )}
          {isLast && allDone ? (
            <button type="button" className="btn btn-sm" disabled={busy || act.busy} onClick={onFinish}>
              {T("پایان راهنما", "Finish the guide")}
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-sm" disabled={act.busy || busy} onClick={() => void markStep(false)}>
                {completed.includes(step) ? T("ادامه", "Continue") : T("انجام شد / ادامه", "Done / continue")}
                <Icon name="arrow" className="size-4 rtl:rotate-180" />
              </button>
              {!completed.includes(step) && (
                <button type="button" className="link text-sm" disabled={act.busy || busy} onClick={() => void markStep(true)}>
                  {T("فعلاً رد کن", "Skip for now")}
                </button>
              )}
              {isLast && !allDone && (
                <button type="button" className="btn btn-sm btn-outline" disabled={busy || act.busy} onClick={onFinish}>
                  {T("پایان راهنما", "Finish the guide")}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
