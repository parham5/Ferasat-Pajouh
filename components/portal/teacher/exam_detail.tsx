"use client";

import type { Locale } from "@/content/levels";
import { apiPost, useApi } from "@/lib/client/api";
import { Empty, Icon, StatusBadge } from "@/components/ui/kit";
import { portalHref } from "@/components/site/paths";
import { Panel, Query, dateText, numText, useAct, type Rec } from "../ui";

export function TeacherExamDetail({ locale, id }: { locale: Locale; id: string }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>(`teacher/exams/${id}`);
  const publishResultsAct = useAct();
  const publishResults = async (attemptId: string, published: boolean) => {
    const ok = await publishResultsAct.run(() => apiPost(`teacher/attempts/${attemptId}/publish-results`, { published }), published ? T("نتایج منتشر شد.", "Results published.") : T("نتایج پنهان شد.", "Results hidden."));
    if (ok) q.reload();
  };

  return (
    <div>
      <a href={portalHref(locale, "TEACHER", "exams")} className="link mb-4 inline-flex items-center gap-1 text-sm">
        <Icon name="arrowLeft" className="size-4 rotate-180 rtl:rotate-0" />
        {T("بازگشت به آزمون‌ها", "Back to exams")}
      </a>
      <Query q={q} locale={locale}>
        {(d) => {
          const exam = d.exam;
          const attempts = d.attempts ?? [];
          return (
            <div>
              <div className="card mb-5 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="eyebrow">{exam.kind} · {exam.mode} · {exam.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی", "Turkish")} · {exam.levelCode}</p>
                    <h2 className="display text-2xl">{exam.title}</h2>
                    <p className="mt-1 text-sm muted">{exam.description}</p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs border ${exam.isPublished ? "border-[var(--color-turquoise)] bg-[var(--color-turquoise)]/10 text-[var(--color-turquoise-deep)]" : "border-[var(--line)] bg-transparent text-[var(--muted)]"}`}>
                      {exam.isPublished ? T("منتشرشده", "Published") : T("پیش‌نویس", "Draft")}
                    </span>
                    {exam.class && (
                      <span className="text-xs font-mono">{exam.class.code}</span>
                    )}
                  </div>
                </div>
                <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs muted">{T("مدت", "Duration")}</dt>
                    <dd className="font-mono">{numText(exam.durationMinutes, locale)} {T("دقیقه", "min")}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("نمرهٔ قبولی", "Pass score")}</dt>
                    <dd className="font-mono">{numText(exam.passScore, locale)}٪</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("حداکثر تلاش", "Max attempts")}</dt>
                    <dd className="font-mono">{numText(exam.maxAttempts, locale)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("سوال‌ها", "Questions")}</dt>
                    <dd className="font-mono" dir="ltr">{exam._count?.questions ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("تلاش‌ها", "Attempts")}</dt>
                    <dd className="font-mono" dir="ltr">{exam._count?.attempts ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("نمایش نتایج", "Show results")}</dt>
                    <dd>{exam.showResults}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("از", "From")}</dt>
                    <dd>{exam.availableFrom ? dateText(exam.availableFrom, locale, true) : "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("تا", "To")}</dt>
                    <dd>{exam.availableUntil ? dateText(exam.availableUntil, locale, true) : "—"}</dd>
                  </div>
                </dl>
              </div>

              <Panel title={T("تلاش‌های دانش‌آموزان", "Student attempts")} pad={false}>
                {attempts.length ? (
                  <div className="divide-y" style={{ borderColor: "var(--line)" }}>
                    {attempts.map((a: Rec) => (
                      <div key={a.id} className="p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
                          <div className="min-w-0">
                            <p className="font-semibold">{a.student?.firstName} {a.student?.lastName}</p>
                            <p className="text-xs muted">{exam.title} · {T("تلاش","Attempt")} {numText(a.attemptNumber, locale)}</p>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <StatusBadge status={a.status} locale={locale} />
                            {a.score !== null && a.score !== undefined && <span className="font-bold">{numText(a.score, locale)} / {numText(a.maxScore, locale)}</span>}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <a className="btn btn-sm" href={portalHref(locale, "TEACHER", `exams/attempt/${a.id}`)}>
                            {T("بررسی پاسخ‌ها", "Review answers")}
                          </a>
                          {!a.resultsPublished && !a.manualPending && a.status !== "IN_PROGRESS" && (
                            <button type="button" className="btn btn-sm btn-outline" onClick={() => void publishResults(a.id, true)} disabled={publishResultsAct.busy}>
                              {T("انتشار نتایج", "Publish results")}
                            </button>
                          )}
                          {a.manualPending && (
                            <span className="badge badge-warn text-xs">{T("در انتظار نمره‌دهی", "Awaiting grading")}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4"><Empty icon="exam">{T("هنوز کسی در آزمون شرکت نکرده است.", "No attempts yet.")}</Empty></div>
                )}
              </Panel>


            </div>
          );
        }}
      </Query>
    </div>
  );
}
