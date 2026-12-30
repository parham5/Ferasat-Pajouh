"use client";

import { useRef, useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiPost, uploadFile, useApi } from "@/lib/client/api";
import { Empty, Icon, StatusBadge } from "@/components/ui/kit";
import { portalHref } from "@/components/site/paths";
import { FlashBar, Panel, Pill, Query, dateText, numText, useAct, type Rec } from "../ui";

/* ============================== Materials & books ============================== */

export function StudentMaterials({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/resources");
  const act = useAct();

  const track = async (resourceId: string, okMsg: string) => {
    const ok = await act.run(() => apiPost("student/events/track", { resourceId }), okMsg);
    if (ok) q.reload();
  };

  return (
    <Query q={q} locale={locale}>
      {(d) => (
        <div>
          <FlashBar act={act} locale={locale} />
          {d.enrollmentCount === 0 ? (
            <Empty icon="folder">{T("با ثبت‌نام در نخستین کلاس، منابع و کتاب‌های آموزشی شما اینجا نمایش داده می‌شود.", "Once you enrol in your first class, your learning resources and books appear here.")}</Empty>
          ) : (
            <>
              <Panel title={T("منابع کلاس‌ها", "Class resources")}>
                {d.resources?.length ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    {d.resources.map((r: Rec) => (
                      <article key={r.id} className="card-quiet p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="eyebrow">{r.kind}</p>
                            <h3 className="font-bold">{locale === "fa" ? r.titleFa : r.titleEn}</h3>
                            <p className="text-xs muted">{r.class?.code} · {locale === "fa" ? r.class?.course?.titleFa : r.class?.course?.titleEn}</p>
                          </div>
                          <Pill>{r.kind}</Pill>
                        </div>
                        {(r.descriptionFa || r.descriptionEn) && <p className="mt-2 text-sm">{locale === "fa" ? r.descriptionFa : r.descriptionEn}</p>}
                        <div className="mt-3 flex flex-wrap gap-2">
                          {r.url && (
                            <a className="btn btn-sm btn-outline" href={r.url} target="_blank" rel="noreferrer">
                              <Icon name="external" className="size-4" />
                              {T("باز کردن پیوند", "Open link")}
                            </a>
                          )}
                          {r.file?.id && (
                            <a className="btn btn-sm btn-outline" href={`/api/files/${r.file.id}`} target="_blank" rel="noreferrer">
                              <Icon name="download" className="size-4" />
                              {r.file.originalName}
                            </a>
                          )}
                          <button type="button" className="btn btn-sm" disabled={act.busy} onClick={() => track(r.id, T("مطالعهٔ منبع ثبت شد.", "Resource view recorded."))}>
                            {T("مطالعه کردم", "I studied this")}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <Empty icon="folder">{T("هنوز منبعی برای کلاس‌های شما منتشر نشده است.", "No resources have been published for your classes yet.")}</Empty>
                )}
              </Panel>

              <Panel title={T("کتاب‌های دوره", "Course books")} lead={T("کتاب‌های متناسب با زبان و سطح کلاس‌های فعال شما.", "Books matching the language and level of your classes.")}>
                {d.books?.length ? (
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {d.books.map((b: Rec) => (
                      <article key={b.id} className="card-quiet p-4">
                        <p className="eyebrow">{b.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی استانبولی", "Turkish")} · {b.levelCode}</p>
                        <h3 className="font-bold">{locale === "fa" ? b.titleFa : b.titleEn}</h3>
                        {(b.descriptionFa || b.descriptionEn) && <p className="mt-1 text-sm muted">{locale === "fa" ? b.descriptionFa : b.descriptionEn}</p>}
                        {b.isbn && <p className="mt-2 text-xs muted" dir="ltr">ISBN {b.isbn}</p>}
                      </article>
                    ))}
                  </div>
                ) : (
                  <Empty icon="book">{T("کتابی برای سطح فعلی شما ثبت نشده است.", "No books recorded for your current level.")}</Empty>
                )}
              </Panel>
            </>
          )}
        </div>
      )}
    </Query>
  );
}

/* ============================== Assignments ============================== */

export function StudentAssignments({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/assignments");
  return (
    <Query q={q} locale={locale}>
      {(d) =>
        d.assignments?.length ? (
          <div className="space-y-3">
            {d.assignments.map((a: Rec) => {
              const sub = a.submissions?.[0];
              const late = !sub && new Date(a.dueAt).getTime() < Date.now();
              return (
                <article key={a.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="text-xs muted">{locale === "fa" ? a.class?.course?.titleFa : a.class?.course?.titleEn} · {a.class?.code}</p>
                    <h3 className="font-bold">{a.title}</h3>
                    <p className="mt-0.5 text-sm muted">
                      {T("مهلت تحویل: ", "Due: ")}{dateText(a.dueAt, locale, true)} · {T("نمرهٔ کامل: ", "Max score: ")}{numText(a.maxScore, locale)}
                      {a.allowFile ? ` · ${T("پیوست مجاز", "Attachments allowed")}` : ""}
                    </p>
                    {sub?.grade !== null && sub?.grade !== undefined && (
                      <p className="mt-1 text-sm font-semibold">{T("نمره: ", "Grade: ")}{numText(sub.grade, locale)} / {numText(a.maxScore, locale)}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {sub ? <StatusBadge status={sub.status} locale={locale} /> : late ? <Pill tone="bad">{T("مهلت گذشته", "Overdue")}</Pill> : <Pill tone="warn">{T("تحویل‌نشده", "Not submitted")}</Pill>}
                    <a className="btn btn-sm" href={portalHref(locale, "STUDENT", `assignments/${a.id}`)}>
                      {sub ? T("مشاهده", "View") : T("تحویل تکلیف", "Submit")}
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Empty icon="task">{T("هنوز تکلیفی برای کلاس‌های شما منتشر نشده است.", "No assignments have been published for your classes yet.")}</Empty>
        )
      }
    </Query>
  );
}

export function StudentAssignmentDetail({ locale, id }: { locale: Locale; id: string }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>(`student/assignments/${id}`);
  const act = useAct();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string | null>(null);

  return (
    <div>
      <a href={portalHref(locale, "STUDENT", "assignments")} className="link mb-4 inline-flex items-center gap-1 text-sm">
        <Icon name="arrowLeft" className="size-4 rotate-180 rtl:rotate-0" />
        {T("بازگشت به تکالیف", "Back to assignments")}
      </a>
      <Query q={q} locale={locale}>
        {(d) => {
          const a = d.assignment;
          const sub = a.submissions?.[0];
          const locked = sub && (sub.status === "GRADED" || sub.status === "RETURNED");
          const value = text ?? sub?.text ?? "";
          const duePassed = new Date(a.dueAt).getTime() < Date.now();

          const submit = async (e: FormEvent) => {
            e.preventDefault();
            const files = Array.from(fileRef.current?.files ?? []);
            const fileIds: string[] = [];
            for (const f of files) {
              const uploaded = await uploadFile(f, "assignment");
              fileIds.push(uploaded.id);
            }
            const ok = await act.run(
              () => apiPost(`student/assignments/${a.id}/submit`, { text: value.trim(), fileIds }),
              duePassed ? T("پاسخ شما با تأخیر ثبت شد.", "Your submission was recorded as late.") : T("تکلیف با موفقیت تحویل شد.", "Assignment submitted successfully."),
            );
            if (ok) {
              setText(null);
              if (fileRef.current) fileRef.current.value = "";
              q.reload();
            }
          };

          return (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
              <div>
                <Panel title={a.title} lead={`${locale === "fa" ? a.class?.course?.titleFa : a.class?.course?.titleEn} · ${a.class?.code} · ${T("مدرس: ", "Teacher: ")}${a.teacher?.firstName ?? ""} ${a.teacher?.lastName ?? ""}`}>
                  <p className="whitespace-pre-line text-sm leading-7">{a.description}</p>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div><dt className="text-xs muted">{T("مهلت تحویل", "Due date")}</dt><dd>{dateText(a.dueAt, locale, true)}</dd></div>
                    <div><dt className="text-xs muted">{T("نمرهٔ کامل", "Max score")}</dt><dd>{numText(a.maxScore, locale)}</dd></div>
                    <div><dt className="text-xs muted">{T("پیوست فایل", "File attachment")}</dt><dd>{a.allowFile ? T("مجاز (حداکثر ۵ فایل)", "Allowed (up to 5 files)") : T("غیرمجاز", "Not allowed")}</dd></div>
                    <div><dt className="text-xs muted">{T("وضعیت من", "My status")}</dt><dd>{sub ? <StatusBadge status={sub.status} locale={locale} /> : <Pill tone="warn">{T("تحویل‌نشده", "Not submitted")}</Pill>}</dd></div>
                  </dl>
                </Panel>

                {sub && (
                  <Panel title={T("پاسخ ثبت‌شدهٔ من", "My submitted work")}>
                    {sub.text && <p className="whitespace-pre-line text-sm leading-7">{sub.text}</p>}
                    {sub.attachments?.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {sub.attachments.map((att: Rec) => (
                          <li key={att.id}><a className="link inline-flex items-center gap-1 text-sm" href={`/api/files/${att.file?.id}`} target="_blank" rel="noreferrer"><Icon name="download" className="size-4" />{att.file?.originalName}</a></li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-2 text-xs muted">{T("ارسال‌شده در ", "Submitted ")}{dateText(sub.submittedAt, locale, true)} · {T("تلاش ", "Attempt ")}{numText(sub.attemptNo, locale)}</p>
                    {(sub.grade !== null && sub.grade !== undefined) && (
                      <div className="card-quiet mt-3 p-3">
                        <p className="font-bold">{T("نمره: ", "Grade: ")}{numText(sub.grade, locale)} / {numText(a.maxScore, locale)}</p>
                        {sub.feedback && <p className="mt-1 whitespace-pre-line text-sm">{T("بازخورد مدرس: ", "Teacher feedback: ")}{sub.feedback}</p>}
                      </div>
                    )}
                  </Panel>
                )}
              </div>

              <div>
                <Panel title={locked ? T("تکلیف نمره‌دهی شده است", "Assignment has been graded") : sub ? T("ویرایش و ارسال دوباره", "Edit & resubmit") : T("ارسال پاسخ", "Submit your work")}>
                  <FlashBar act={act} locale={locale} />
                  {locked ? (
                    <p className="text-sm muted">{T("پس از نمره‌دهی یا بازگرداندن تکلیف، امکان ویرایش پاسخ وجود ندارد.", "Once an assignment is graded or returned, the submission can no longer be edited.")}</p>
                  ) : (
                    <form onSubmit={submit} className="space-y-3">
                      <div>
                        <label className="label" htmlFor="sub-text">{T("متن پاسخ", "Your answer")}</label>
                        <textarea id="sub-text" className="textarea" maxLength={10000} value={value} onChange={(e) => setText(e.target.value)} placeholder={T("پاسخ خود را بنویسید…", "Write your answer…")} />
                      </div>
                      {a.allowFile && (
                        <div>
                          <label className="label" htmlFor="sub-files">{T("پیوست فایل (اختیاری، حداکثر ۵ فایل)", "Attach files (optional, up to 5)")}</label>
                          <input id="sub-files" ref={fileRef} type="file" multiple className="input" />
                          <p className="mt-1 text-xs muted">{T("فایل‌ها هنگام ارسال بارگذاری می‌شوند. حجم هر فایل حداکثر ۲۰ مگابایت.", "Files upload when you submit. Each file up to 20 MB.")}</p>
                        </div>
                      )}
                      {duePassed && <p className="text-xs" style={{ color: "var(--warn)" }}>{T("مهلت تحویل گذشته است؛ پاسخ شما با وضعیت «با تأخیر» ثبت می‌شود.", "The deadline has passed; your submission will be marked late.")}</p>}
                      <button type="submit" className="btn w-full" disabled={act.busy}>{act.busy ? T("در حال ارسال…", "Submitting…") : sub ? T("ارسال دوباره", "Resubmit") : T("تحویل تکلیف", "Submit assignment")}</button>
                    </form>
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
