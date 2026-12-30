"use client";

import type { Locale } from "@/content/levels";
import { apiPost, useApi } from "@/lib/client/api";
import { Empty, Icon, StatusBadge } from "@/components/ui/kit";
import { portalHref } from "@/components/site/paths";
import { FlashBar, Panel, Query, dateText, numText, useAct, type Rec } from "../ui";

export function TeacherDashboard({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("teacher/summary");
  const gradeAct = useAct();

  const gradeSubmission = async (submissionId: string, grade: number, feedback: string) => {
    const ok = await gradeAct.run(
      () => apiPost(`teacher/submissions/${submissionId}/grade`, { grade, feedback }),
      T("نمره ثبت شد و دانش‌آموز مطلع گردید.", "Grade recorded and student notified."),
    );
    if (ok) q.reload();
  };

  return (
    <Query q={q} locale={locale}>
      {(d) => (
        <div>
          <FlashBar act={gradeAct} locale={locale} />

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card flex items-start gap-3 p-4"><span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange"><Icon name="book" /></span><div className="min-w-0"><p className="text-xs muted">{T("کلاس‌های فعال", "Active classes")}</p><p className="display text-2xl leading-tight">{numText(d.classes?.filter((c: Rec) => c.status === "ACTIVE").length, locale)}</p><p className="mt-0.5 text-xs muted">{T("از کل کلاس‌ها", "of total classes")}</p></div></div>
            <div className="card flex items-start gap-3 p-4"><span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange"><Icon name="task" /></span><div className="min-w-0"><p className="text-xs muted">{T("تکالیف در انتظار نمره‌دهی", "Submissions awaiting grading")}</p><p className="display text-2xl leading-tight">{numText(d.pendingSubmissionCount, locale)}</p><p className="mt-0.5 text-xs muted">{d.pendingSubmissionCount > 0 ? T("تکالیف تحویلشده بدون نمره", "Submitted without grade") : T("هیچ تکلیفی در انتظار نیست", "No submissions awaiting")}</p></div></div>
            <div className="card flex items-start gap-3 p-4"><span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange"><Icon name="exam" /></span><div className="min-w-0"><p className="text-xs muted">{T("آزمون‌های در انتظار نمره‌دهی دستی", "Exams awaiting manual grading")}</p><p className="display text-2xl leading-tight">{numText(d.manualPendingCount, locale)}</p><p className="mt-0.5 text-xs muted">{d.manualPendingCount > 0 ? T("پاسخ‌های تشریحی بدون نمره", "Written answers without score") : T("همهٔ پاسخ‌ها نمره‌داده شده‌اند", "All answers graded")}</p></div></div>
            <div className="card flex items-start gap-3 p-4"><span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange"><Icon name="flag" /></span><div className="min-w-0"><p className="text-xs muted">{T("درخواست‌های بازبینی نمره", "Grade review requests")}</p><p className="display text-2xl leading-tight">{numText(d.openReviews, locale)}</p><p className="mt-0.5 text-xs muted">{d.openReviews > 0 ? T("در انتظار پاسخ مدرس", "Awaiting teacher response") : T("هیچ درخواستی نیست", "No requests")}</p></div></div>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Panel title={T("جلسه‌های پیش رو", "Upcoming sessions")} actions={<a className="link text-sm" href={portalHref(locale, "TEACHER", "schedule")}>{T("برنامهٔ کامل", "Full schedule")}</a>}>
              {d.upcomingSessions?.length ? (
                <ul className="space-y-2">
                  {d.upcomingSessions.map((s: Rec) => (
                    <li key={s.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <span>
                        <span className="block font-semibold">{locale === "fa" ? s.class?.course?.titleFa : s.class?.course?.titleEn} <span className="muted">({s.class?.code})</span></span>
                        <span className="muted">{dateText(s.startsAt, locale, true)} · {s.roomName ?? "—"}</span>
                      </span>
                      <StatusBadge status={s.status} locale={locale} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty icon="calendar">{T("جلسه‌ای برنامه‌ریزی نشده است.", "No sessions scheduled.")}</Empty>
              )}
            </Panel>

            <Panel title={T("تکالیف در انتظار نمره‌دهی", "Submissions awaiting grading")} pad={false}>
              {d.pendingSubmissions?.length ? (
                <div className="divide-y" style={{ borderColor: "var(--line)" }}>
                  {d.pendingSubmissions.map((s: Rec) => (
                    <div key={s.id} className="p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                        <div className="min-w-0">
                          <p className="font-semibold">{s.assignment?.title}</p>
                          <p className="text-xs muted">{s.student?.firstName} {s.student?.lastName} · {locale === "fa" ? s.assignment?.class?.course?.titleFa : s.assignment?.class?.course?.titleEn}</p>
                        </div>
                        <span className="text-xs font-mono">{numText(s.assignment?.maxScore, locale)}</span>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" className="btn btn-sm btn-outline" onClick={() => void gradeSubmission(s.id, 0, "")} disabled={gradeAct.busy}>{T("نمره‌دهی", "Grade")}</button>
                        <a className="btn btn-sm" href={portalHref(locale, "TEACHER", `assignments/${s.assignmentId}`)}>{T("مشاهده تکلیف", "View assignment")}</a>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4"><Empty icon="task">{T("هیچ تکلیفی در انتظار نمره‌دهی نیست.", "No submissions awaiting grading.")}</Empty></div>
              )}
            </Panel>

            <Panel title={T("آزمون‌های در انتظار نمره‌دهی دستی", "Exams awaiting manual grading")} pad={false}>
              {d.manualAttempts?.length ? (
                <div className="divide-y" style={{ borderColor: "var(--line)" }}>
                  {d.manualAttempts.map((a: Rec) => (
                    <div key={a.id} className="p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                        <div className="min-w-0">
                          <p className="font-semibold">{a.exam?.title}</p>
                          <p className="text-xs muted">{a.student?.firstName} {a.student?.lastName} · تلاش {numText(a.attemptNumber, locale)}</p>
                        </div>
                        <button type="button" className="btn btn-sm btn-outline" onClick={() => {
                          window.location.href = portalHref(locale, "TEACHER", `exams/attempt/${a.id}`);
                        }}>{T("بررسی پاسخ‌ها", "Review answers")}</button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4"><Empty icon="exam">{T("هیچ آزمونی در انتظار نمره‌دهی دستی نیست.", "No exams awaiting manual grading.")}</Empty></div>
              )}
            </Panel>

            <Panel title={T("درخواست‌های بازبینی نمره", "Grade review requests")} actions={<a className="link text-sm" href={portalHref(locale, "TEACHER", "reviews")}>{T("همهٔ درخواست‌ها", "All requests")}</a>}>
              {d.openReviews > 0 ? (
                <p className="text-sm">{T("There are", "There are")} <b>{numText(d.openReviews, locale)}</b> {T("درخواست بازبینی در انتظار پاسخ شما است.", "grade review requests awaiting your response.")}</p>
              ) : (
                <Empty icon="flag">{T("هیچ درخواست بازبینی نمره‌ای نیست.", "No grade review requests.")}</Empty>
              )}
            </Panel>

            <Panel title={T("اطلاعیه‌های تازه", "Recent announcements")} pad={false}>
              {d.announcements?.length ? (
                <ul className="space-y-2">
                  {d.announcements.map((a: Rec) => (
                    <li key={a.id} className="card-quiet p-3 text-sm">
                      <p className="font-semibold">{locale === "fa" ? a.titleFa : a.titleEn}</p>
                      <p className="mt-1 text-xs muted whitespace-pre-line">{locale === "fa" ? a.bodyFa : a.bodyEn}</p>
                      <p className="mt-1 text-xs muted">{dateText(a.publishedAt, locale)}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty icon="megaphone">{T("اطلاعیه‌ای وجود ندارد.", "No announcements.")}</Empty>
              )}
            </Panel>
          </div>
        </div>
      )}
    </Query>
  );
}
