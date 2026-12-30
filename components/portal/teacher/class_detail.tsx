"use client";

import { isMeetingLink } from "@/lib/meeting";
import type { Locale } from "@/content/levels";
import { useApi } from "@/lib/client/api";
import { Empty, Icon, StatusBadge } from "@/components/ui/kit";
import { portalHref } from "@/components/site/paths";
import { Panel, Query, TableWrap, dateText, numText, type Rec } from "../ui";

export function TeacherClassDetail({ locale, id }: { locale: Locale; id: string }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>(`teacher/classes/${id}`);

  return (
    <div>
      <a href={portalHref(locale, "TEACHER", "classes")} className="link mb-4 inline-flex items-center gap-1 text-sm">
        <Icon name="arrowLeft" className="size-4 rotate-180 rtl:rotate-0" />
        {T("بازگشت به کلاس‌ها", "Back to classes")}
      </a>
      <Query q={q} locale={locale}>
        {(d) => {
          const c = d.class;
          return (
            <div>
              <div className="card mb-5 p-4">
                <p className="eyebrow">{c.course?.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی استانبولی", "Turkish")} · {c.course?.levelCode} · {c.code}</p>
                <h2 className="display text-2xl">{locale === "fa" ? c.course?.titleFa : c.course?.titleEn}</h2>
                <p className="mt-1 text-sm muted">{locale === "fa" ? c.course?.summaryFa : c.course?.summaryEn}</p>
                <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-xs muted">{T("مدرس", "Teacher")}</dt>
                    <dd className="font-semibold">{c.teacher?.firstName} {c.teacher?.lastName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("ترم", "Term")}</dt>
                    <dd>{locale === "fa" ? c.term?.nameFa : c.term?.nameEn}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("کلاس/اتاق", "Classroom")}</dt>
                    <dd>{c.classroom?.name ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("تاریخ‌ها", "Dates")}</dt>
                    <dd>{dateText(c.startDate, locale)} — {dateText(c.endDate, locale)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("نوع کلاس", "Class type")}</dt>
                    <dd>{c.mode}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("ظرفیت", "Capacity")}</dt>
                    <dd dir="ltr">{c._count?.enrollments ?? 0} / {c.capacity}</dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("وضعیت", "Status")}</dt>
                    <dd><StatusBadge status={c.status} locale={locale} /></dd>
                  </div>
                  <div>
                    <dt className="text-xs muted">{T("نشست‌ها", "Sessions")}</dt>
                    <dd dir="ltr">{c._count?.sessions ?? 0}</dd>
                  </div>
                </dl>
                {isMeetingLink(c.meetingUrl) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a className="btn btn-sm" href={c.meetingUrl} target="_blank" rel="noreferrer">
                      <Icon name="external" className="size-4" />
                      {T("ورود به کلاس آنلاین", "Join online class")}
                    </a>
                    {c.conversation?.id && (
                      <a className="btn btn-sm btn-outline" href={`${portalHref(locale, "TEACHER", "messages")}?conversation=${c.conversation.id}`}>
                        <Icon name="chat" className="size-4" />
                        {T("گفت‌وگوی کلاس", "Class conversation")}
                      </a>
                    )}
                  </div>
                )}
              </div>

              <div className="grid gap-5 lg:grid-cols-3">
                <Panel title={T("دانش‌آموزان", "Students")} pad={false}>
                  {c.enrollments?.length ? (
                    <TableWrap>
                      <table className="table">
                        <thead>
                          <tr>
                            <th>{T("نام", "Name")}</th>
                            <th>{T("گروه سنی", "Age group")}</th>
                            <th>{T("وضعیت ثبت‌نام", "Enrollment status")}</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          {c.enrollments.map((e: Rec) => (
                            <tr key={e.id}>
                              <td>
                                <span className="block font-semibold">{e.student?.firstName} {e.student?.lastName}</span>
                              </td>
                              <td>{e.student?.student?.ageGroup ?? "—"}</td>
                              <td><StatusBadge status={e.status} locale={locale} /></td>
                              <td>
                                <a className="link text-sm" href={portalHref(locale, "TEACHER", `students/${e.studentId}`)}>
                                  {T("مشاهده پرونده", "View profile")}
                                </a>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </TableWrap>
                  ) : (
                    <div className="p-4"><Empty icon="users">{T("هیچ دانش‌آموزی ثبت‌نام نکرده است.", "No students enrolled.")}</Empty></div>
                  )}
                </Panel>

                <Panel title={T("نشست‌ها", "Sessions")} pad={false}>
                  {c.sessions?.length ? (
                    <ul className="space-y-2">
                      {c.sessions.map((s: Rec) => (
                        <li key={s.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                          <span>
                            <span className="block font-semibold">{dateText(s.startsAt, locale, true)}</span>
                            <span className="text-xs muted">{s.roomName ?? "—"} · {s.kind}</span>
                          </span>
                          <StatusBadge status={s.status} locale={locale} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="p-4"><Empty icon="calendar">{T("هیچ نشستی برنامه‌ریزی نشده است.", "No sessions scheduled.")}</Empty></div>
                  )}
                </Panel>

                <Panel title={T("منابع کلاس", "Class resources")} pad={false}>
                  {c.resources?.length ? (
                    <ul className="space-y-2">
                      {c.resources.map((r: Rec) => (
                        <li key={r.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                          <span>
                            <span className="block font-semibold">{locale === "fa" ? r.titleFa : r.titleEn}</span>
                            <span className="text-xs muted">{r.kind}</span>
                          </span>
                          {r.file?.id && (
                            <a className="btn btn-sm btn-outline" href={`/api/files/${r.file.id}`} target="_blank" rel="noreferrer">
                              <Icon name="download" className="size-4" />
                              {r.file.originalName}
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="p-4"><Empty icon="folder">{T("هیچ منبعی منتشر نشده است.", "No resources published.")}</Empty></div>
                  )}
                </Panel>

                <Panel title={T("تکالیف", "Assignments")} pad={false}>
                  {c.assignments?.length ? (
                    <ul className="space-y-2">
                      {c.assignments.map((a: Rec) => {
                        const count = (a as Rec & { _count?: { submissions?: number } })._count?.submissions ?? 0;
                        return (
                          <li key={a.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                            <span>
                              <span className="block font-semibold">{a.title}</span>
                              <span className="text-xs muted">{T("نمرهٔ کامل: ", "Max score: ")}{numText(a.maxScore, locale)} · {T("تحویل‌ها: ", "Submissions: ")}{count}</span>
                            </span>
                            <a className="btn btn-sm btn-outline" href={portalHref(locale, "TEACHER", `assignments/${a.id}`)}>
                              {T("بررسی پاسخ‌ها", "Review submissions")}
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="p-4"><Empty icon="task">{T("هیچ تکلیفی ثبت نشده است.", "No assignments created.")}</Empty></div>
                  )}
                </Panel>

                <Panel title={T("آزمون‌ها", "Exams")} pad={false}>
                  {c.exams?.length ? (
                    <ul className="space-y-2">
                      {c.exams.map((e: Rec) => {
                        const count = (e as Rec & { _count?: { attempts?: number } })._count?.attempts ?? 0;
                        return (
                          <li key={e.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                            <span>
                              <span className="block font-semibold">{e.title}</span>
                              <span className="text-xs muted">{e.kind} · {e.mode} · {T("تلاش‌ها: ", "Attempts: ")}{count}</span>
                            </span>
                            <a className="btn btn-sm btn-outline" href={portalHref(locale, "TEACHER", `exams/${e.id}`)}>
                              {T("مشاهده تلاش‌ها", "View attempts")}
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="p-4"><Empty icon="exam">{T("هیچ آزمونی ثبت نشده است.", "No exams created.")}</Empty></div>
                  )}
                </Panel>

                <Panel title={T("کارت‌های نمره", "Report cards")} pad={false}>
                  {c.reportCards?.length ? (
                    <ul className="space-y-2">
                      {c.reportCards.map((r: Rec) => (
                        <li key={r.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                          <span>
                            <span className="block font-semibold">{r.termLabelFa}</span>
                            <span className="text-xs muted">{r.student?.firstName} {r.student?.lastName}</span>
                          </span>
                          <StatusBadge status={r.status} locale={locale} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="p-4"><Empty icon="chart">{T("هیچ کارنامه‌ای ثبت نشده است.", "No report cards.")}</Empty></div>
                  )}
                </Panel>
              </div>
            </div>
          );
        }}
      </Query>
    </div>
  );
}
