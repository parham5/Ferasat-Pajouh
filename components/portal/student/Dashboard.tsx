"use client";

import { isMeetingLink } from "@/lib/meeting";
import { useState, type ReactNode } from "react";
import type { Locale } from "@/content/levels";
import { apiDelete, apiPost, apiPut, useApi } from "@/lib/client/api";
import { Empty, Icon } from "@/components/ui/kit";
import { href, portalHref } from "@/components/site/paths";
import { FlashBar, Panel, Pill, Query, dateText, moneyText, numText, useAct, weekdayName, type Rec } from "../ui";
import { DEFAULT_DASHBOARD_LAYOUT, type DashboardLayout, type DashboardWidgetId } from "@/lib/services/student-dashboard";
import { StudentOnboarding } from "./Onboarding";

/* ============================== Dashboard ============================== */

type WidgetMeta = { icon: string; title: (T: (fa: string, en: string) => string) => string };

const WIDGET_META: Record<DashboardWidgetId, WidgetMeta> = {
  upcoming: { icon: "calendar", title: (T) => T("جلسه‌های پیش رو", "Upcoming classes") },
  week: { icon: "clock", title: (T) => T("برنامهٔ هفتهٔ آینده", "This week's schedule") },
  assignments: { icon: "task", title: (T) => T("تکالیف باز", "Pending homework") },
  exams: { icon: "exam", title: (T) => T("آزمون‌های در دسترس", "Upcoming exams") },
  grades: { icon: "edit", title: (T) => T("نمرات اخیر", "Recent grades") },
  progress: { icon: "star", title: (T) => T("پیشرفت یادگیری", "Learning progress") },
  cefr: { icon: "roadmap", title: (T) => T("مسیر سطح CEFR", "CEFR level progression") },
  skills: { icon: "chart", title: (T) => T("عملکرد چهار مهارت", "Four-skill performance") },
  notifications: { icon: "bell", title: (T) => T("اعلان‌ها و اطلاعیه‌ها", "Notifications & announcements") },
  achievements: { icon: "spark", title: (T) => T("دستاوردها و جایزه‌ها", "Achievements & rewards") },
};

const SKILL_KEYS = ["reading", "writing", "speaking", "listening"] as const;
const SKILL_LABELS: Record<(typeof SKILL_KEYS)[number], [string, string]> = {
  reading: ["خواندن", "Reading"],
  writing: ["نوشتن", "Writing"],
  speaking: ["گفتار", "Speaking"],
  listening: ["شنیدن", "Listening"],
};
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export function StudentDashboard({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/summary");
  return (
    <Query q={q} locale={locale}>
      {(d) => <DashboardBody d={d} locale={locale} onChanged={q.reload} />}
    </Query>
  );
}

function DashboardBody({ d, locale, onChanged }: { d: Rec; locale: Locale; onChanged: () => void }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const act = useAct();
  const onbAct = useAct();
  const initial: DashboardLayout = d.profile?.dashboard ?? DEFAULT_DASHBOARD_LAYOUT;
  const [layout, setLayout] = useState<DashboardLayout>({ order: [...initial.order], hidden: [...initial.hidden] });
  const [editing, setEditing] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const finishOnboarding = async (action: "complete" | "skip") => {
    await onbAct.run(() => apiPost("student/onboarding", { action }), action === "skip" ? T("راهنما بسته شد. هر زمان می‌توانید آن را از تنظیمات باز کنید.", "Guide hidden. You can reopen it from settings.") : T("خوش آمدید! مسیر یادگیری شما آماده است.", "Welcome! Your learning journey is ready."));
    onChanged();
  };

  const persist = async (next: DashboardLayout, message?: string) => {
    const previous = layout;
    setLayout(next);
    setSavedNote(null);
    const result = await act.run(() => apiPut<{ layout: DashboardLayout }>("student/dashboard", next), message ?? T("چیدمان داشبورد ذخیره شد.", "Dashboard layout saved."));
    if (!result) {
      setLayout(previous);
      return false;
    }
    setSavedNote(T("ذخیره شد.", "Saved."));
    return true;
  };

  const visible = layout.order.filter((id) => !layout.hidden.includes(id));

  const move = (id: DashboardWidgetId, direction: -1 | 1) => {
    const index = visible.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= visible.length) return;
    const reordered = [...visible];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    const hidden = layout.order.filter((w) => layout.hidden.includes(w));
    void persist({ order: [...reordered, ...hidden], hidden: layout.hidden });
  };

  const hide = (id: DashboardWidgetId) => {
    if (layout.hidden.includes(id)) return;
    const hidden = [...layout.hidden, id];
    const order = [...layout.order.filter((w) => w !== id), id];
    setEditing(true);
    void persist({ order, hidden }, T("ویجت پنهان شد. از بخش «ویجت‌های پنهان» می‌توانید آن را برگردانید.", "Widget hidden. You can restore it from Hidden widgets."));
  };

  const restore = (id: DashboardWidgetId) => {
    const hidden = layout.hidden.filter((w) => w !== id);
    void persist({ order: layout.order, hidden }, T("ویجت نمایش داده شد.", "Widget restored."));
  };

  const reset = async () => {
    setSavedNote(null);
    const result = await act.run(() => apiDelete<{ layout: DashboardLayout }>("student/dashboard"), T("داشبورد به چیدمان پیش‌فرض برگشت.", "Dashboard reset to the default layout."));
    if (result) setLayout({ order: [...DEFAULT_DASHBOARD_LAYOUT.order], hidden: [] });
  };

  const startExam = async (examId: string) => {
    const res = await act.run(() => apiPost<{ attempt: { id: string } }>(`student/exams/${examId}/start`));
    if (res?.attempt?.id) window.location.href = portalHref(locale, "STUDENT", `exams/attempt/${res.attempt.id}`);
  };

  const renderWidget = (id: DashboardWidgetId): ReactNode => {
    switch (id) {
      case "upcoming":
        return d.upcomingSessions?.length ? (
          <ul className="space-y-2">
            {d.upcomingSessions.map((s: Rec) => (
              <li key={s.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span>
                  <span className="block font-semibold">
                    {locale === "fa" ? s.class?.course?.titleFa : s.class?.course?.titleEn} <span className="muted">({s.class?.code})</span>
                  </span>
                  <span className="muted">
                    {dateText(s.startsAt, locale, true)}
                    {s.class?.teacher?.firstName ? ` — ${T("مدرس: ", "Teacher: ")}${s.class.teacher.firstName} ${s.class.teacher.lastName ?? ""}` : ""}
                  </span>
                </span>
                {isMeetingLink(s.class?.meetingUrl) && (
                  <a href={s.class.meetingUrl} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline">
                    <Icon name="external" className="size-4" />
                    {T("ورود به کلاس آنلاین", "Join online class")}
                  </a>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon="calendar">{T("جلسهٔ برنامه‌ریزی‌شده‌ای ندارید.", "You have no scheduled sessions.")}</Empty>
        );
      case "week": {
        const sessions: Rec[] = d.weekSessions ?? [];
        if (!sessions.length) return <Empty icon="calendar">{T("در هفتهٔ آینده جلسه‌ای ندارید.", "You have no sessions in the next seven days.")}</Empty>;
        const groups = new Map<string, Rec[]>();
        for (const s of sessions) {
          const key = new Date(s.startsAt).toISOString().slice(0, 10);
          groups.set(key, [...(groups.get(key) ?? []), s]);
        }
        return (
          <ul className="space-y-3">
            {Array.from(groups.entries()).map(([day, items]) => (
              <li key={day}>
                <p className="mb-1 text-xs font-semibold muted">
                  {weekdayName(new Date(`${day}T00:00:00`).getDay(), locale)} · {dateText(day, locale)}
                </p>
                <ul className="space-y-1.5">
                  {items.map((s) => (
                    <li key={s.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                      <span className="font-semibold">{locale === "fa" ? s.class?.course?.titleFa : s.class?.course?.titleEn}</span>
                      <span className="muted">{dateText(s.startsAt, locale, true)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        );
      }
      case "assignments":
        return d.pendingCount > 0 ? (
          <>
            <p className="mb-2 text-xs muted">{T(`${numText(d.pendingCount, locale)} تکلیف در انتظار تحویل`, `${d.pendingCount} assignment(s) awaiting submission`)}</p>
            <ul className="space-y-2">
              {d.pendingAssignments.map((a: Rec) => (
                <li key={a.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <span>
                    <span className="block font-semibold">{a.title}</span>
                    <span className="muted">
                      {locale === "fa" ? a.class?.course?.titleFa : a.class?.course?.titleEn} — {T("مهلت: ", "Due: ")}
                      {dateText(a.dueAt, locale, true)}
                    </span>
                  </span>
                  <a href={portalHref(locale, "STUDENT", `assignments/${a.id}`)} className="btn btn-sm">
                    {T("مشاهده و تحویل", "Open & submit")}
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Empty icon="task">{T("تکلیف بازی ندارید.", "You have no open assignments.")}</Empty>
        );
      case "exams":
        return d.exams?.length ? (
          <ul className="space-y-2">
            {d.exams.map((e: Rec) => (
              <li key={e.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span>
                  <span className="block font-semibold">{e.title}</span>
                  <span className="muted">
                    {T("مدت: ", "Duration: ")}
                    {numText(e.durationMinutes, locale)} {T("دقیقه", "min")} — {T("مهلت: ", "Until: ")}
                    {dateText(e.availableUntil, locale, true)}
                  </span>
                </span>
                {e.inProgressAttemptId ? (
                  <a href={portalHref(locale, "STUDENT", `exams/attempt/${e.inProgressAttemptId}`)} className="btn btn-sm">
                    {T("ادامهٔ آزمون", "Resume")}
                  </a>
                ) : e.canStart ? (
                  <button type="button" className="btn btn-sm" disabled={act.busy} onClick={() => startExam(e.id)}>
                    {T("شروع آزمون", "Start exam")}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon="exam">{T("در حال حاضر آزمونی برای شما باز نیست.", "No exams are open for you right now.")}</Empty>
        );
      case "grades":
        return d.recentGraded?.length ? (
          <ul className="space-y-2 text-sm">
            {d.recentGraded.map((s: Rec) => (
              <li key={s.id} className="card-quiet flex items-center justify-between gap-2 p-3">
                <span>{s.assignment?.title}</span>
                <span className="font-bold">
                  {numText(s.grade, locale)} / {numText(s.assignment?.maxScore, locale)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon="task">{T("هنوز نمره‌ای ثبت نشده است.", "No grades recorded yet.")}</Empty>
        );
      case "progress":
        return d.progress ? (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold">
                {T("سطح ", "Level ")}
                {numText(d.progress.level, locale)}
              </span>
              <span className="muted">
                {numText(d.progress.current, locale)} / {numText(d.progress.needed, locale)} XP
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full" style={{ background: "var(--panel-2)" }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={d.progress.percent ?? 0} aria-label={T("پیشرفت سطح", "Level progress")}>
              <div className="h-full rounded-full bg-[var(--color-orange)]" style={{ width: `${d.progress.percent ?? 0}%` }} />
            </div>
            <p className="mt-2 text-xs muted">
              {T(`سطح ${numText(d.progress.level, locale)} — ${numText(d.progress.percent, locale)}٪ تا سطح بعد`, `Level ${d.progress.level} — ${d.progress.percent}% to the next level`)}
            </p>
            {d.recommendations?.length > 0 && (
              <ul className="mt-3 space-y-2">
                {d.recommendations.map((r: Rec) => (
                  <li key={r.id} className="card-quiet p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <a href={href(locale, r.href)} className="link font-semibold">
                        {locale === "fa" ? r.titleFa : r.titleEn}
                      </a>
                      <Pill tone={r.priority === "HIGH" ? "orange" : "default"}>
                        {r.priority === "HIGH" ? T("مهم", "High") : r.priority === "MEDIUM" ? T("متوسط", "Medium") : T("کم", "Low")}
                      </Pill>
                    </div>
                    <p className="muted mt-1">{locale === "fa" ? r.reasonFa : r.reasonEn}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <Empty icon="star">{T("پیشرفت یادگیری پس از فعال‌شدن پروندهٔ شما نمایش داده می‌شود.", "Learning progress appears once your student profile is active.")}</Empty>
        );
      case "cefr": {
        const tree: Rec[] = d.skillTree ?? [];
        const cefr = d.cefr ?? {};
        if (!tree.length) return <Empty icon="roadmap">{T("مسیر سطح‌ها پس از ثبت‌نام در نخستین دوره نمایش داده می‌شود.", "Your level path appears after you enrol in your first course.")}</Empty>;
        return (
          <div>
            <div className="flex flex-wrap items-center gap-1.5" aria-hidden="true">
              {LEVELS.map((lv, i) => (
                <span key={lv} className={`grid h-8 flex-1 place-items-center rounded text-xs font-bold ${i < (cefr.cefrIndex ?? 0) ? "bg-[var(--color-orange)] text-[var(--color-charcoal)]" : "card-quiet"}`}>
                  {lv}
                </span>
              ))}
            </div>
            <p className="mt-2 text-sm">
              {T("شاخص سطح: ", "CEFR index: ")}
              <b>
                {numText(cefr.cefrIndex ?? 0, locale)} / {numText(cefr.total ?? 6, locale)}
              </b>
            </p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {tree.map((node) => (
                <li key={node.level} className="flex items-center justify-between gap-2">
                  <span dir="ltr" className="font-semibold">{node.level}</span>
                  {node.status === "COMPLETED" ? (
                    <Pill tone="ok">{T("تکمیل‌شده", "Completed")}</Pill>
                  ) : node.status === "CURRENT" ? (
                    <Pill tone="orange">{T("سطح فعلی", "Current")}</Pill>
                  ) : (
                    <Pill>{T("قفل", "Locked")}</Pill>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      }
      case "skills": {
        const skills = d.skills as Record<string, number> | null;
        if (!skills) return <Empty icon="chart">{T("پس از انتشار نخستین کارنامه، عملکرد چهار مهارت اینجا نمایش داده می‌شود.", "Four-skill performance appears after your first report card is published.")}</Empty>;
        return (
          <div className="space-y-2.5">
            {SKILL_KEYS.map((k) => (
              <div key={k}>
                <div className="flex justify-between text-xs">
                  <span>{T(SKILL_LABELS[k][0], SKILL_LABELS[k][1])}</span>
                  <span>{numText(skills[k], locale)} / 100</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full" style={{ background: "var(--panel-2)" }}>
                  <div className="h-full rounded-full bg-[var(--color-turquoise)]" style={{ width: `${Math.max(0, Math.min(100, skills[k] ?? 0))}%` }} />
                </div>
              </div>
            ))}
          </div>
        );
      }
      case "notifications": {
        const items: Rec[] = d.notifications ?? [];
        return (
          <div className="space-y-3">
            {items.length ? (
              <ul className="space-y-1.5 text-sm">
                {items.map((n) => (
                  <li key={n.id} className={`card-quiet flex items-start justify-between gap-2 p-3 ${n.readAt ? "opacity-75" : ""}`}>
                    <span className="min-w-0">
                      <span className="block font-semibold">
                        {locale === "fa" ? n.titleFa : n.titleEn}
                        {!n.readAt && <span className="badge badge-orange ms-2">{T("تازه", "New")}</span>}
                      </span>
                      <span className="block text-xs muted">{locale === "fa" ? n.bodyFa : n.bodyEn}</span>
                    </span>
                    {n.link && (
                      <a className="link shrink-0 text-xs" href={href(locale, n.link)}>
                        {T("مشاهده", "Open")}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm muted">{T("اعلان شخصی تازه‌ای ندارید.", "You have no new personal notifications.")}</p>
            )}
            {d.announcements?.length ? (
              <ul className="space-y-2 text-sm">
                {d.announcements.map((a: Rec) => (
                  <li key={a.id} className="card-quiet p-3">
                    <p className="font-semibold">{locale === "fa" ? a.titleFa : a.titleEn}</p>
                    <p className="muted mt-1 line-clamp-2 whitespace-pre-line">{locale === "fa" ? a.bodyFa : a.bodyEn}</p>
                    <p className="mt-1 text-xs muted">{dateText(a.publishedAt, locale)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="megaphone">{T("اطلاعیه‌ای منتشر نشده است.", "No announcements published.")}</Empty>
            )}
          </div>
        );
      }
      case "achievements": {
        const recent: Rec[] = d.achievements?.recent ?? [];
        return (
          <div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="card-quiet p-3">
                <p className="display text-xl">{numText(d.profile?.xp, locale)}</p>
                <p className="text-xs muted">XP</p>
              </div>
              <div className="card-quiet p-3">
                <p className="display text-xl">{numText(d.profile?.coins, locale)}</p>
                <p className="text-xs muted">{T("سکه", "Coins")}</p>
              </div>
              <div className="card-quiet p-3">
                <p className="display text-xl">{numText(d.achievements?.total ?? 0, locale)}</p>
                <p className="text-xs muted">{T("دستاورد", "Achievements")}</p>
              </div>
            </div>
            {recent.length ? (
              <ul className="mt-3 space-y-1.5 text-sm">
                {recent.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2">
                    <span>{locale === "fa" ? a.achievement?.titleFa : a.achievement?.titleEn}</span>
                    <span className="text-xs muted">{dateText(a.unlockedAt, locale)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm muted">{T("هنوز دستاوردی باز نشده است. با انجام تکالیف و آزمون‌ها نخستین دستاورد را بگیرید.", "No achievements unlocked yet. Submit homework and take exams to earn your first one.")}</p>
            )}
            <a className="btn btn-sm btn-outline mt-3" href={href(locale, "/virtual-academy")}>
              <Icon name="spark" className="size-4" />
              {T("آکادمی مجازی و جایزه‌ها", "Virtual academy & rewards")}
            </a>
          </div>
        );
      }
    }
  };

  const widgetActions = (id: DashboardWidgetId): ReactNode => {
    const meta = WIDGET_META[id];
    const visibleLabel = meta.title(T);
    if (!editing) {
      if (id === "upcoming") return <a className="link text-sm" href={portalHref(locale, "STUDENT", "schedule")}>{T("برنامهٔ کامل", "Full schedule")}</a>;
      if (id === "assignments") return <a className="link text-sm" href={portalHref(locale, "STUDENT", "assignments")}>{T("همهٔ تکالیف", "All assignments")}</a>;
      if (id === "exams") return <a className="link text-sm" href={portalHref(locale, "STUDENT", "exams")}>{T("همهٔ آزمون‌ها", "All exams")}</a>;
      if (id === "progress") return <a className="link text-sm" href={portalHref(locale, "STUDENT", "roadmap")}>{T("مسیر یادگیری", "Learning roadmap")}</a>;
      if (id === "notifications") return <a className="link text-sm" href={portalHref(locale, "STUDENT", "notifications")}>{T("همهٔ اعلان‌ها", "All notifications")}</a>;
      return null;
    }
    const index = visible.indexOf(id);
    return (
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" className="btn btn-sm btn-outline" disabled={act.busy || index <= 0} onClick={() => move(id, -1)} aria-label={T(`انتقال «${visibleLabel}» به بالا`, `Move ${visibleLabel} up`)} title={T("انتقال به بالا", "Move up")}>
          <Icon name="arrow" className="size-3.5 -rotate-90" />
          <span className="sr-only sm:not-sr-only">{T("بالا", "Up")}</span>
        </button>
        <button type="button" className="btn btn-sm btn-outline" disabled={act.busy || index < 0 || index >= visible.length - 1} onClick={() => move(id, 1)} aria-label={T(`انتقال «${visibleLabel}» به پایین`, `Move ${visibleLabel} down`)} title={T("انتقال به پایین", "Move down")}>
          <Icon name="arrow" className="size-3.5 rotate-90" />
          <span className="sr-only sm:not-sr-only">{T("پایین", "Down")}</span>
        </button>
        <button type="button" className="btn btn-sm btn-outline" disabled={act.busy} onClick={() => hide(id)} aria-label={T(`پنهان‌کردن «${visibleLabel}»`, `Hide ${visibleLabel}`)}>
          {T("پنهان", "Hide")}
        </button>
      </div>
    );
  };

  return (
    <div>
      <FlashBar act={act} locale={locale} />
      <FlashBar act={onbAct} locale={locale} />
      <div aria-live="polite" className="sr-only">{savedNote ?? ""}</div>

      {d.profile && !d.profile.onboardingDone && (
        <StudentOnboarding locale={locale} data={d} busy={onbAct.busy} onSkipAll={() => finishOnboarding("skip")} onFinish={() => finishOnboarding("complete")} onProgress={onChanged} />
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatBox icon="star" label={T("امتیاز تجربه (XP)", "Experience (XP)")} value={numText(d.profile?.xp, locale)} sub={d.progress ? T(`سطح ${numText(d.progress.level, locale)} — ${numText(d.progress.percent, locale)}٪ تا سطح بعد`, `Level ${d.progress.level} — ${d.progress.percent}% to next`) : undefined} />
        <StatBox icon="coin" label={T("سکه", "Coins")} value={numText(d.profile?.coins, locale)} sub={T("در آکادمی مجازی خرج کنید", "Spend in the virtual academy")} />
        <StatBox icon="wallet" label={T("ماندهٔ شهریه", "Tuition balance")} value={moneyText(d.finance?.outstanding, locale)} sub={T("پرداخت‌شده: ", "Paid: ") + moneyText(d.finance?.paid, locale)} />
        <StatBox icon="certificate" label={T("گواهی‌های معتبر", "Valid certificates")} value={numText(d.certificates, locale)} sub={T(`${numText(d.enrollments?.filter((e: Rec) => e.status === "ACTIVE").length, locale)} کلاس فعال`, `${d.enrollments?.filter((e: Rec) => e.status === "ACTIVE").length ?? 0} active classes`)} />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs muted">
          {T("داشبورد خود را شخصی‌سازی کنید: ترتیب ویجت‌ها را تغییر دهید یا برخی را پنهان کنید.", "Personalise your dashboard: reorder widgets or hide the ones you do not need.")}
        </p>
        <div className="flex flex-wrap gap-2">
          {editing ? (
            <>
              <button type="button" className="btn btn-sm btn-outline" disabled={act.busy} onClick={reset}>
                <Icon name="refresh" className="size-3.5" />
                {T("بازنشانی به پیش‌فرض", "Reset to default")}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setEditing(false)}>
                {T("پایان شخصی‌سازی", "Done customising")}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setEditing(true)} aria-expanded={editing}>
              <Icon name="gear" className="size-3.5" />
              {T("شخصی‌سازی داشبورد", "Customise dashboard")}
            </button>
          )}
        </div>
      </div>

      {editing && (
        <div className="card mt-3 p-3 text-sm" role="status">
          {T("برای جابه‌جایی یا پنهان‌کردن هر ویجت از دکمه‌های روی آن استفاده کنید. تغییرات به‌صورت خودکار ذخیره می‌شوند.", "Use the buttons on each widget to move or hide it. Changes are saved automatically.")}
        </div>
      )}

      {editing && layout.hidden.length > 0 && (
        <Panel title={T("ویجت‌های پنهان", "Hidden widgets")} lead={T("ویجت‌هایی که پنهان کرده‌اید؛ برای نمایش دوباره دکمهٔ «نمایش» را بزنید.", "Widgets you hid; press Show to bring one back.")}>
          <ul className="flex flex-wrap gap-2">
            {layout.hidden.map((id) => {
              const label = WIDGET_META[id].title(T);
              return (
                <li key={id} className="card-quiet flex items-center gap-2 p-2 text-sm">
                  <Icon name={WIDGET_META[id].icon} className="size-4 text-orange" />
                  <span>{label}</span>
                  <button type="button" className="btn btn-sm" disabled={act.busy} onClick={() => restore(id)} aria-label={T(`نمایش «${label}»`, `Show ${label}`)}>
                    {T("نمایش", "Show")}
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      {visible.length === 0 ? (
        <div className="card mt-4 p-4">
          <Empty icon="star">{T("همهٔ ویجت‌ها پنهان شده‌اند. برای بازگرداندن آن‌ها «بازنشانی به پیش‌فرض» را بزنید.", "All widgets are hidden. Press Reset to default to bring them back.")}</Empty>
        </div>
      ) : (
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
          {visible.map((id) => {
            const meta = WIDGET_META[id];
            const title = meta.title(T);
            return (
              <section key={id} data-widget={id} aria-labelledby={`widget-${id}`} className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3" style={{ borderColor: "var(--line)" }}>
                  <h2 id={`widget-${id}`} className="flex items-center gap-2 text-base font-bold">
                    <Icon name={meta.icon} className="size-4 text-orange" />
                    {title}
                  </h2>
                  {widgetActions(id)}
                </div>
                <div className="p-4">{renderWidget(id)}</div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StatBox({ icon, label, value, sub }: { icon: string; label: string; value: string; sub?: string }) {
  return (
    <div className="card flex items-start gap-3 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange">
        <Icon name={icon} />
      </span>
      <div className="min-w-0">
        <p className="text-xs muted">{label}</p>
        <p className="display text-2xl leading-tight">{value}</p>
        {sub && <p className="mt-0.5 text-xs muted">{sub}</p>}
      </div>
    </div>
  );
}
