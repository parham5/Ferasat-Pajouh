"use client";

import type { Locale } from "@/content/levels";
import { apiPost, useApi } from "@/lib/client/api";
import { Empty, Icon, StatusBadge } from "@/components/ui/kit";
import { portalHref } from "@/components/site/paths";
import { FlashBar, Panel, Query, TableWrap, dateText, numText, useAct, type Rec } from "../ui";

export function TeacherAssignmentDetail({ locale, id }: { locale: Locale; id: string }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>(`teacher/assignments/${id}`);
  const gradeAct = useAct();

  const grade = async (submissionId: string, grade: number, feedback: string) => {
    const ok = await gradeAct.run(() => apiPost(`teacher/submissions/${submissionId}/grade`, { grade, feedback }), T("نمره ثبت شد.", "Grade recorded."));
    if (ok) q.reload();
  };

  return (
    <div>
      <a href={portalHref(locale, "TEACHER", "assignments")} className="link mb-4 inline-flex items-center gap-1 text-sm">
        <Icon name="arrowLeft" className="size-4 rotate-180 rtl:rotate-0" />
        {T("بازگشت به تکالیف", "Back to assignments")}
      </a>
      <Query q={q} locale={locale}>
        {(d) => {
          const a = d.assignment;
          const submissions = a.submissions ?? [];
          return (
            <div>
              <div className="card mb-5 p-4">
                <p className="eyebrow">{a.class?.code}</p>
                <h2 className="display text-2xl">{a.title}</h2>
                <p className="mt-1 text-sm muted">{a.description}</p>
                <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs muted">{T("کلاس", "Class")}</dt>
                    <dd className="font-semibold">{a.class?.code}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("مهلت تحویل", "Due date")}</dt>
                    <dd>{dateText(a.dueAt, locale)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("نمرهٔ کامل", "Max score")}</dt>
                    <dd className="font-mono">{numText(a.maxScore, locale)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("وضعیت", "Status")}</dt>
                    <dd><StatusBadge status={a.isPublished ? "PUBLISHED" : "DRAFT"} locale={locale} /></dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("فایل مجاز", "File allowed")}</dt>
                    <dd>{a.allowFile ? T("بله", "Yes") : T("خیر", "No")}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("تعداد تحویل‌ها", "Submissions")}</dt>
                    <dd className="font-semibold" dir="ltr">{submissions.length}</dd>
                  </div>
                </dl>
              </div>

              <FlashBar act={gradeAct} locale={locale}/>
              <Panel title={T("پاسخ‌های دانش‌آموزان", "Student submissions")} pad={false}>
                {submissions.length ? (
                  <TableWrap>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>{T("دانش‌آموز", "Student")}</th>
                          <th>{T("تاریخ تحویل", "Submitted")}</th>
                          <th>{T("وضعیت", "Status")}</th>
                          <th>{T("نمره", "Grade")}</th>
                          <th className="text-right"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {submissions.map((s: Rec) => (
                          <tr key={s.id}>
                            <td>
                              <span className="block font-semibold">{s.student?.firstName} {s.student?.lastName}</span>
                              <p dir="auto" className="mt-2 max-w-md whitespace-pre-wrap break-words">{s.text}</p>
                            </td>
                            <td>{dateText(s.submittedAt, locale)}</td>
                            <td><StatusBadge status={s.status} locale={locale} /></td>
                            <td>
                              {s.grade !== null && s.grade !== undefined ? (
                                <span className="font-mono">{numText(s.grade, locale)} / {numText(a.maxScore, locale)}</span>
                              ) : (
                                <span className="text-xs muted">{T("بدون نمره", "No grade")}</span>
                              )}
                            </td>
                            <td className="text-right">
                              {s.status === "SUBMITTED" || s.status === "LATE" ? (
                                <form className="grid min-w-44 gap-2 text-start" onSubmit={event=>{
                                  event.preventDefault();
                                  const data=new FormData(event.currentTarget);
                                  void grade(s.id,Number(data.get("grade")),String(data.get("feedback")));
                                }}>
                                  <label>{T("نمره","Grade")} / {a.maxScore}<input className="input" type="number" name="grade" min={0} max={a.maxScore} required/></label>
                                  <label>{T("بازخورد","Feedback")}<textarea className="textarea" name="feedback" rows={2} maxLength={2000}/></label>
                                  <button type="submit" className="btn btn-sm" disabled={gradeAct.busy}>{T("ثبت نمره","Save grade")}</button>
                                </form>
                              ) : (
                                <span className="text-xs">{T("نمره‌داده شده", "Graded")}</span>
                              )}
                              {s.attachments?.length > 0 && (
                                <div className="mt-1 flex gap-1">
                                  {s.attachments.map((att: Rec) => (
                                    <a key={att.id} className="link text-xs inline-flex items-center gap-1" href={`/api/files/${att.file?.id}`} target="_blank" rel="noreferrer">
                                      <Icon name="download" className="size-3.5" />
                                      {att.file?.originalName}
                                    </a>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableWrap>
                ) : (
                  <div className="p-4"><Empty icon="task">{T("هیچ پاسخی ثبت نشده است.", "No submissions yet.")}</Empty></div>
                )}
              </Panel>
            </div>
          );
        }}
      </Query>
    </div>
  );
}
