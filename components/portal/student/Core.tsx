"use client";

import { registrationCopy as flow, COPY } from "@/content/copy";
import { courseFromId } from "@/content/courses";
import { useDesk } from "@/lib/desk";
import { isMeetingLink } from "@/lib/meeting";
import { useEffect, useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiDelete, apiPatch, apiPost, useApi } from "@/lib/client/api";
import { Icon, Empty, StatusBadge } from "@/components/ui/kit";
import { portalHref } from "@/components/site/paths";
import { FlashBar, Panel, Pill, Query, TableWrap, dateText, numText, useAct, type Rec } from "../ui";

const go = (url: string) => {
  window.location.href = url;
};

/* ============================== Classes ============================== */

export function StudentClasses({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/classes");
  return (
    <Query q={q} locale={locale}>
      {(d) => (
        <div>
          {d.enrollments?.length === 0 && <Empty icon="book">{T("هنوز در کلاسی ثبت‌نام نشده‌اید. از بخش درخواست‌ها می‌توانید درخواست ثبت‌نام ثبت کنید.", "You are not enrolled in any class yet. You can request registration from the Requests section.")}</Empty>}
          <div className="grid gap-4 lg:grid-cols-2">
            {d.enrollments?.map((e: Rec) => {
              const c = e.class;
              const next = c.sessions?.[0];
              return (
                <article key={e.id} className="card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="eyebrow">{c.course?.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی استانبولی", "Istanbul Turkish")} · {c.course?.levelCode}</p>
                      <h3 className="text-lg font-bold">{locale === "fa" ? c.course?.titleFa : c.course?.titleEn}</h3>
                      <p className="text-xs muted">{c.code} · {locale === "fa" ? c.term?.nameFa : c.term?.nameEn} · {T("مدرس: ", "Teacher: ")}{c.teacher?.firstName} {c.teacher?.lastName}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge status={e.status} locale={locale} />
                      {c.status !== e.status && <span className="text-[0.7rem] muted">{T("وضعیت کلاس: ", "Class: ")}{c.status}</span>}
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div><dt className="text-xs muted">{T("شروع — پایان", "Start — end")}</dt><dd>{dateText(c.startDate, locale)} — {dateText(c.endDate, locale)}</dd></div>
                    <div><dt className="text-xs muted">{T("هم‌کلاسی‌ها", "Classmates")}</dt><dd>{numText(c._count?.enrollments, locale)} / {numText(c.capacity, locale)}</dd></div>
                    <div><dt className="text-xs muted">{T("جلسهٔ بعدی", "Next session")}</dt><dd>{next ? dateText(next.startsAt, locale, true) : "—"}</dd></div>
                    <div><dt className="text-xs muted">{T("نتیجهٔ نهایی", "Final result")}</dt><dd>{e.finalGrade !== null && e.finalGrade !== undefined ? `${numText(e.finalGrade, locale)} / 100` : "—"}</dd></div>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a className="btn btn-sm" href={portalHref(locale, "STUDENT", `classes/${c.id}`)}>{T("جزئیات کلاس", "Class details")}</a>
                    {isMeetingLink(c.meetingUrl) && (
                      <a className="btn btn-sm btn-outline" href={c.meetingUrl} target="_blank" rel="noreferrer">{T("کلاس آنلاین", "Online class")}</a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </Query>
  );
}

export function StudentClassDetail({ locale, id }: { locale: Locale; id: string }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>(`student/classes/${id}`);
  return (
    <div>
      <BackLink locale={locale} to="classes" label={T("بازگشت به کلاس‌ها", "Back to classes")} />
      <Query q={q} locale={locale}>
        {(d) => {
          const c = d.class;
          return (
            <div>
              <div className="card mb-5 p-4">
                <p className="eyebrow">{c.course?.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی استانبولی", "Istanbul Turkish")} · {c.course?.levelCode} · {c.code}</p>
                <h2 className="display text-2xl">{locale === "fa" ? c.course?.titleFa : c.course?.titleEn}</h2>
                <p className="mt-1 text-sm muted">{locale === "fa" ? c.course?.summaryFa : c.course?.summaryEn}</p>
                <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div><dt className="text-xs muted">{T("مدرس", "Teacher")}</dt><dd>{c.teacher?.firstName} {c.teacher?.lastName}</dd></div>
                  <div><dt className="text-xs muted">{T("ترم", "Term")}</dt><dd>{locale === "fa" ? c.term?.nameFa : c.term?.nameEn}</dd></div>
                  <div><dt className="text-xs muted">{T("کلاس/اتاق", "Classroom")}</dt><dd>{c.classroom?.name ?? "—"}</dd></div>
                  <div><dt className="text-xs muted">{T("بازهٔ کلاس", "Dates")}</dt><dd>{dateText(c.startDate, locale)} — {dateText(c.endDate, locale)}</dd></div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2">
                  {isMeetingLink(c.meetingUrl) && <a className="btn btn-sm" href={c.meetingUrl} target="_blank" rel="noreferrer"><Icon name="external" className="size-4" />{T("ورود به کلاس آنلاین", "Join online class")}</a>}
                  {c.conversation?.id && <a className="btn btn-sm btn-outline" href={`${portalHref(locale, "STUDENT", "messages")}?c=${c.conversation.id}`}><Icon name="chat" className="size-4" />{T("گفت‌وگوی کلاس", "Class conversation")}</a>}
                  <a className="btn btn-sm btn-outline" href={portalHref(locale, "STUDENT", "exams")}><Icon name="exam" className="size-4" />{T("آزمون‌های کلاس", "Class exams")}</a>
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <Panel title={T("جلسه‌ها", "Sessions")}>
                  {c.sessions?.length ? (
                    <ul className="space-y-2 text-sm">
                      {c.sessions.map((s: Rec) => (
                        <li key={s.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3">
                          <span>
                            <span className="block font-semibold">{dateText(s.startsAt, locale, true)}</span>
                            <span className="muted">{s.roomName ?? c.classroom?.name ?? "—"} · {s.kind}</span>
                          </span>
                          <StatusBadge status={s.status} locale={locale} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty icon="calendar">{T("هنوز جلسه‌ای زمان‌بندی نشده است.", "No sessions scheduled yet.")}</Empty>
                  )}
                </Panel>

                <Panel title={T("هم‌کلاسی‌ها", "Classmates")}>
                  {c.enrollments?.length ? (
                    <ul className="flex flex-wrap gap-2 text-sm">
                      {c.enrollments.map((e: Rec) => (
                        <li key={e.id} className="badge">{e.student?.firstName} {e.student?.lastName}</li>
                      ))}
                    </ul>
                  ) : (
                    <Empty icon="users">{T("فهرست هم‌کلاسی‌ها خالی است.", "No classmates yet.")}</Empty>
                  )}
                </Panel>

                <Panel title={T("تکالیف این کلاس", "Assignments in this class")}>
                  {d.assignments?.length ? (
                    <ul className="space-y-2 text-sm">
                      {d.assignments.map((a: Rec) => {
                        const sub = a.submissions?.[0];
                        return (
                          <li key={a.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3">
                            <span>
                              <span className="block font-semibold">{a.title}</span>
                              <span className="muted">{T("مهلت: ", "Due: ")}{dateText(a.dueAt, locale, true)}</span>
                            </span>
                            <span className="flex items-center gap-2">
                              {sub ? <StatusBadge status={sub.status} locale={locale} /> : <Pill tone="warn">{T("تحویل‌نشده", "Not submitted")}</Pill>}
                              <a className="btn btn-sm btn-outline" href={portalHref(locale, "STUDENT", `assignments/${a.id}`)}>{T("باز کردن", "Open")}</a>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <Empty icon="task">{T("تکلیفی برای این کلاس ثبت نشده است.", "No assignments for this class.")}</Empty>
                  )}
                </Panel>

                <Panel title={T("منابع کلاس", "Class resources")}>
                  {c.resources?.length ? (
                    <ul className="space-y-2 text-sm">
                      {c.resources.map((r: Rec) => (
                        <li key={r.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3">
                          <span>
                            <span className="block font-semibold">{locale === "fa" ? r.titleFa : r.titleEn}</span>
                            <span className="muted">{r.kind}</span>
                          </span>
                          {r.url && <a className="btn btn-sm btn-outline" href={r.url} target="_blank" rel="noreferrer"><Icon name="external" className="size-4" />{T("باز کردن", "Open")}</a>}
                          {r.file?.id && <a className="btn btn-sm btn-outline" href={`/api/files/${r.file.id}`} target="_blank" rel="noreferrer"><Icon name="download" className="size-4" />{r.file.originalName}</a>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty icon="folder">{T("منبعی برای این کلاس منتشر نشده است.", "No resources published for this class.")}</Empty>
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

function BackLink({ locale, to, label }: { locale: Locale; to: string; label: string }) {
  return (
    <a href={portalHref(locale, "STUDENT", to)} className="link mb-4 inline-flex items-center gap-1 text-sm">
      <Icon name="arrowLeft" className="size-4 rotate-180 rtl:rotate-0" />
      {label}
    </a>
  );
}

/* ============================== Schedule ============================== */

export function StudentSchedule({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/schedule");
  return (
    <Query q={q} locale={locale}>
      {(d) => {
        const groups = new Map<string, Rec[]>();
        for (const s of d.sessions ?? []) {
          const key = new Date(s.startsAt).toISOString().slice(0, 10);
          groups.set(key, [...(groups.get(key) ?? []), s]);
        }
        if (!groups.size) return <Empty icon="calendar">{T("در این بازه جلسه‌ای ندارید.", "You have no sessions in this window.")}</Empty>;
        return (
          <div className="space-y-4">
            <p className="text-sm muted">{T("بازهٔ نمایش: ", "Showing: ")}{dateText(d.from, locale)} — {dateText(d.to, locale)}</p>
            {Array.from(groups.entries()).map(([day, sessions]) => (
              <section key={day} className="card overflow-hidden">
                <h3 className="border-b px-4 py-2 text-sm font-bold" style={{ borderColor: "var(--line)" }}>{dateText(day, locale)}</h3>
                <ul>
                  {sessions.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 text-sm last:border-b-0" style={{ borderColor: "var(--line)" }}>
                      <span>
                        <span className="block font-semibold">{locale === "fa" ? s.class?.course?.titleFa : s.class?.course?.titleEn} <span className="muted">({s.class?.code})</span></span>
                        <span className="muted">{dateText(s.startsAt, locale, true)} — {dateText(s.endsAt, locale, true)} · {s.roomName ?? "—"} · {s.kind}</span>
                      </span>
                      <StatusBadge status={s.status} locale={locale} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        );
      }}
    </Query>
  );
}

/* ============================== Notebook ============================== */

const NOTE_COLORS: Record<string, string> = { gold: "var(--color-gold)", turquoise: "var(--color-turquoise)", brick: "var(--color-brick)", ivory: "var(--color-ivory)" };
const EMPTY_NOTE = { title: "", body: "", color: "gold" };

export function StudentNotes({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/notes");
  const act = useAct();
  const [form, setForm] = useState(EMPTY_NOTE);
  const [editId, setEditId] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await act.run(() => (editId ? apiPatch(`student/notes/${editId}`, form) : apiPost("student/notes", form)), editId ? T("یادداشت به‌روزرسانی شد.", "Note updated.") : T("یادداشت ذخیره شد.", "Note saved."));
    if (ok) {
      setForm(EMPTY_NOTE);
      setEditId(null);
      q.reload();
    }
  };
  const edit = (n: Rec) => {
    setEditId(n.id);
    setForm({ title: n.title, body: n.body, color: n.color });
  };
  const remove = async (id: string) => {
    if (!window.confirm(T("این یادداشت حذف شود؟", "Delete this note?"))) return;
    await act.run(() => apiDelete(`student/notes/${id}`), T("یادداشت حذف شد.", "Note deleted."));
    q.reload();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <Panel title={editId ? T("ویرایش یادداشت", "Edit note") : T("یادداشت تازه", "New note")}>
        <FlashBar act={act} locale={locale} />
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="label" htmlFor="note-title">{T("عنوان", "Title")}</label>
            <input id="note-title" className="input" required maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="note-body">{T("متن", "Text")}</label>
            <textarea id="note-body" className="textarea" required maxLength={5000} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="note-color">{T("رنگ", "Colour")}</label>
            <select id="note-color" className="select" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })}>
              <option value="gold">{T("طلایی", "Gold")}</option>
              <option value="turquoise">{T("فیروزه‌ای", "Turquoise")}</option>
              <option value="brick">{T("آجری", "Brick")}</option>
              <option value="ivory">{T("عاجی", "Ivory")}</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn" disabled={act.busy}>{editId ? T("ذخیرهٔ تغییرات", "Save changes") : T("افزودن یادداشت", "Add note")}</button>
            {editId && <button type="button" className="btn btn-outline" onClick={() => { setEditId(null); setForm(EMPTY_NOTE); }}>{T("انصراف", "Cancel")}</button>}
          </div>
        </form>
      </Panel>

      <div>
        <Query q={q} locale={locale}>
          {(d) =>
            d.notes?.length ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {d.notes.map((n: Rec) => (
                  <article key={n.id} className="card p-4" style={{ borderInlineStartWidth: 5, borderInlineStartColor: NOTE_COLORS[n.color] ?? "var(--color-gold)" }}>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold">{n.title}</h3>
                      <span className="text-[0.7rem] muted">{dateText(n.updatedAt, locale)}</span>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm">{n.body}</p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" className="btn btn-sm btn-outline" onClick={() => edit(n)}><Icon name="edit" className="size-4" />{T("ویرایش", "Edit")}</button>
                      <button type="button" className="btn btn-sm btn-outline" onClick={() => remove(n.id)}><Icon name="trash" className="size-4" />{T("حذف", "Delete")}</button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <Empty icon="edit">{T("هنوز یادداشتی ندارید. نخستین یادداشت خود را بنویسید.", "No notes yet. Write your first note.")}</Empty>
            )
          }
        </Query>
      </div>
    </div>
  );
}

/* ============================== Requests ============================== */

export function StudentRequests({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/requests");
  const classesQ = useApi<Rec>("student/classes");
  const desk=useDesk();
  useEffect(()=>{useDesk.getState().load()},[]);
  const regAct = useAct();
  const svcAct = useAct();
  const listAct = useAct();
  const startAct = useAct();
  const [reg, setReg] = useState({ courseId: "", classId: "", preferredDay: "", note: "" });
  const [svc, setSvc] = useState({ kind: "CONSULTATION", classId: "", details: "", preferredAt: "" });

  const enrollments: Rec[] = classesQ.data?.enrollments ?? [];
  const myClasses = enrollments.filter((e) => e.status === "ACTIVE" || e.status === "COMPLETED").map((e) => ({ id: e.classId, label: `${e.class?.code} — ${locale === "fa" ? e.class?.course?.titleFa : e.class?.course?.titleEn}` }));

  const saved=desk.courses.map(courseFromId).filter(c=>c!==null);
  const t=COPY[locale];
  const open=(id:string)=>q.data?.registrations?.find((r:Rec)=>r.courseId===id && ["PENDING","COORDINATION","AWAITING_PAYMENT"].includes(r.status));
  const active=(id:string)=>enrollments.some(e=>e.status==="ACTIVE" && e.class?.courseId===id);
  const submitReg = async (e: FormEvent) => {
    e.preventDefault();
    if (!reg.courseId) return;
    const ok = await regAct.run(() => apiPost("student/requests/registration", reg), T("درخواست ثبت‌نام ثبت شد و در انتظار بررسی آموزشگاه است.", "Registration request submitted and awaits academy review."));
    if (ok) {
      setReg({ courseId: "", classId: "", preferredDay: "", note: "" });
      q.reload();
    }
  };
  const submitSvc = async (e: FormEvent) => {
    e.preventDefault();
    const payload = { ...svc, preferredAt: svc.preferredAt ? new Date(svc.preferredAt).toISOString() : "" };
    const ok = await svcAct.run(() => apiPost("student/requests/service", payload), T("درخواست خدمت ثبت شد.", "Service request submitted."));
    if (ok) {
      setSvc({ kind: "CONSULTATION", classId: "", details: "", preferredAt: "" });
      q.reload();
    }
  };
  const cancelReg = async (id: string) => {
    if (!window.confirm(T("این درخواست ثبت‌نام لغو شود؟", "Cancel this registration request?"))) return;
    await listAct.run(() => apiDelete(`student/requests/registration/${id}`), T("درخواست لغو شد.", "Request cancelled."));
    q.reload();
  };
  const cancelSvc = async (id: string) => {
    if (!window.confirm(T("این درخواست لغو شود؟", "Cancel this request?"))) return;
    await listAct.run(() => apiDelete(`student/requests/service/${id}`), T("درخواست لغو شد.", "Request cancelled."));
    q.reload();
  };
  const startPlacement = async (examId: string) => {
    const res = await startAct.run(() => apiPost<{ attempt: { id: string } }>(`student/exams/${examId}/start`));
    if (res?.attempt?.id) go(portalHref(locale, "STUDENT", `exams/attempt/${res.attempt.id}`));
  };

  const classOptions = (q.data?.classes ?? []).filter((c: Rec) => !reg.courseId || c.courseId === reg.courseId);

  return (
    <Query q={q} locale={locale}>
      {(d) => (
        <div>
          <div className="mb-3"><FlashBar act={listAct} locale={locale} /></div>
          <div className="mb-3"><FlashBar act={startAct} locale={locale} /></div>
          {saved.length>0 && <div className="mb-5"><Panel title={flow.saved[locale]} lead={flow.next[locale]}>
            <ul className="divide-y divide-current/10">
              {saved.map(item=>{
                const match=d.courses.find((c:Rec)=>c.languageCode===item.language && c.levelCode===item.level && c.ageGroup===(item.age==="teens"?"TEENAGERS":item.age.toUpperCase()) && c.format===item.format.toUpperCase());
                const pending=match && open(match.id);
                return <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span>{t.languages[item.language]} <bdi>{item.level}</bdi> · {t.ages[item.age].name} · {t.formats[item.format].name}</span>
                  {!match?<span className="muted text-sm">{flow.unavailable[locale]}</span>:pending?<span>{flow.states[pending.status as keyof typeof flow.states][locale]}</span>:active(match.id)?<span>{flow.active[locale]}</span>:
                    <button type="button" className="btn btn-sm btn-outline" onClick={()=>{
                      setReg({...reg,courseId:match.id,classId:""});
                      document.getElementById("reg-course")?.focus();
                    }}>{flow.choose[locale]}</button>}
                </li>
              })}
            </ul>
          </Panel></div>}
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title={T("درخواست ثبت‌نام در دوره", "Request course registration")} lead={T("آموزشگاه درخواست شما را بررسی و کلاس مناسب را تعیین می‌کند.", "The academy reviews your request and assigns a suitable class.")}>
              <FlashBar act={regAct} locale={locale} />
              <form onSubmit={submitReg} className="space-y-3">
                <div>
                  <label className="label" htmlFor="reg-course">{T("دوره", "Course")}</label>
                  <select id="reg-course" className="select" required value={reg.courseId} onChange={(e) => setReg({ ...reg, courseId: e.target.value, classId: "" })}>
                    <option value="">{T("انتخاب کنید…", "Select…")}</option>
                    {(d.courses ?? []).map((c: Rec) => (
                      <option key={c.id} disabled={Boolean(open(c.id))||active(c.id)} value={c.id}>{locale === "fa" ? c.titleFa : c.titleEn} ({c.languageCode === "en" ? "EN" : "TR"} · {c.levelCode})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="reg-class">{T("کلاس پیشنهادی (اختیاری)", "Preferred class (optional)")}</label>
                  <select id="reg-class" className="select" value={reg.classId} onChange={(e) => setReg({ ...reg, classId: e.target.value })}>
                    <option value="">{T("تفاوتی ندارد", "No preference")}</option>
                    {classOptions.map((c: Rec) => (
                      <option key={c.id} value={c.id}>{c.code} — {locale === "fa" ? c.course?.titleFa : c.course?.titleEn}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="reg-day">{T("روز یا ساعت ترجیحی (اختیاری)", "Preferred day or time (optional)")}</label>
                  <input id="reg-day" className="input" maxLength={80} value={reg.preferredDay} onChange={(e) => setReg({ ...reg, preferredDay: e.target.value })} placeholder={T("مثلاً شنبه و دوشنبه عصر", "e.g. Saturday & Monday evenings")} />
                </div>
                <div>
                  <label className="label" htmlFor="reg-note">{T("توضیحات (اختیاری)", "Notes (optional)")}</label>
                  <textarea id="reg-note" className="textarea" maxLength={800} value={reg.note} onChange={(e) => setReg({ ...reg, note: e.target.value })} />
                </div>
                <button type="submit" className="btn" disabled={regAct.busy || Boolean(open(reg.courseId)) || active(reg.courseId)}>{T("ثبت درخواست ثبت‌نام", "Submit registration request")}</button>
              </form>
            </Panel>

            <Panel title={T("درخواست خدمت آموزشی", "Request a learning service")} lead={T("کلاس خصوصی، جلسهٔ جبرانی، مشاوره یا موارد دیگر.", "Private class, makeup session, consultation or other.")}>
              <FlashBar act={svcAct} locale={locale} />
              <form onSubmit={submitSvc} className="space-y-3">
                <div>
                  <label className="label" htmlFor="svc-kind">{T("نوع درخواست", "Request type")}</label>
                  <select id="svc-kind" className="select" value={svc.kind} onChange={(e) => setSvc({ ...svc, kind: e.target.value })}>
                    <option value="CONSULTATION">{T("مشاورهٔ آموزشی", "Educational consultation")}</option>
                    <option value="PRIVATE_CLASS">{T("کلاس خصوصی", "Private class")}</option>
                    <option value="MAKEUP_CLASS">{T("جلسهٔ جبرانی", "Makeup session")}</option>
                    <option value="OTHER">{T("سایر", "Other")}</option>
                  </select>
                </div>
                {svc.kind === "MAKEUP_CLASS" && (
                  <div>
                    <label className="label" htmlFor="svc-class">{T("کلاس مربوط", "Related class")}</label>
                    <select id="svc-class" className="select" required value={svc.classId} onChange={(e) => setSvc({ ...svc, classId: e.target.value })}>
                      <option value="">{T("انتخاب کنید…", "Select…")}</option>
                      {myClasses.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </div>
                )}
                <div>
                  <label className="label" htmlFor="svc-details">{T("توضیحات", "Details")}</label>
                  <textarea id="svc-details" className="textarea" required minLength={5} maxLength={1500} value={svc.details} onChange={(e) => setSvc({ ...svc, details: e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor="svc-when">{T("زمان پیشنهادی (اختیاری)", "Preferred time (optional)")}</label>
                  <input id="svc-when" type="datetime-local" className="input" value={svc.preferredAt} onChange={(e) => setSvc({ ...svc, preferredAt: e.target.value })} />
                </div>
                <button type="submit" className="btn" disabled={svcAct.busy}>{T("ثبت درخواست", "Submit request")}</button>
              </form>
            </Panel>
          </div>

          <Panel title={T("درخواست‌های ثبت‌نام من", "My registration requests")}>
            {d.registrations?.length ? (
              <TableWrap>
                <table className="table">
                  <thead><tr><th>{T("دوره", "Course")}</th><th>{T("وضعیت", "Status")}</th><th>{T("تاریخ", "Date")}</th><th>{T("یادداشت آموزشگاه", "Academy note")}</th><th /></tr></thead>
                  <tbody>
                    {d.registrations.map((r: Rec) => (
                      <tr key={r.id}>
                        <td>{locale === "fa" ? r.course?.titleFa : r.course?.titleEn}</td>
                        <td>{flow.states[r.status as keyof typeof flow.states]?.[locale] ?? <StatusBadge status={r.status} locale={locale} />}
                          {r.invoice && <a className="link block" href={portalHref(locale,"STUDENT","finance")}>{flow.finance[locale]} · <bdi>{r.invoice.number}</bdi></a>}
                        </td>
                        <td>{dateText(r.createdAt, locale)}</td>
                        <td>{d.classes?.find((c:Rec)=>c.id===r.classId)?.code} {r.adminNote ?? "—"}</td>
                        <td>{["PENDING","COORDINATION"].includes(r.status) && <button type="button" className="btn btn-sm btn-outline" disabled={listAct.busy} onClick={() => cancelReg(r.id)}>{T("لغو", "Cancel")}</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <Empty icon="send">{T("درخواست ثبت‌نامی ندارید.", "You have no registration requests.")}</Empty>
            )}
          </Panel>

          <Panel title={T("درخواست‌های خدمت من", "My service requests")}>
            {d.service?.length ? (
              <TableWrap>
                <table className="table">
                  <thead><tr><th>{T("نوع", "Type")}</th><th>{T("توضیحات", "Details")}</th><th>{T("وضعیت", "Status")}</th><th>{T("تاریخ", "Date")}</th><th /></tr></thead>
                  <tbody>
                    {d.service.map((r: Rec) => (
                      <tr key={r.id}>
                        <td>{r.kind}</td>
                        <td className="max-w-md whitespace-pre-line">{r.details}</td>
                        <td><StatusBadge status={r.status} locale={locale} /></td>
                        <td>{dateText(r.createdAt, locale)}</td>
                        <td>{r.status === "PENDING" && <button type="button" className="btn btn-sm btn-outline" disabled={listAct.busy} onClick={() => cancelSvc(r.id)}>{T("لغو", "Cancel")}</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <Empty icon="send">{T("درخواست خدمتی ندارید.", "You have no service requests.")}</Empty>
            )}
          </Panel>

          <Panel title={T("آزمون‌های تعیین سطح", "Placement exams")} lead={T("با انجام آزمون تعیین سطح، سطح پیشنهادی شما در پرونده ثبت می‌شود.", "Taking a placement exam records a suggested level on your profile.")}>
            {d.placementExams?.length ? (
              <ul className="space-y-2">
                {d.placementExams.map((ex: Rec) => (
                  <li key={ex.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                    <span>
                      <span className="block font-semibold">{ex.title}</span>
                      <span className="muted">{ex.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی استانبولی", "Turkish")} · {T("مدت: ", "Duration: ")}{numText(ex.durationMinutes, locale)} {T("دقیقه", "min")} · {ex.mode}</span>
                    </span>
                    <button type="button" className="btn btn-sm" disabled={startAct.busy} onClick={() => startPlacement(ex.id)}>{T("شروع تعیین سطح", "Start placement")}</button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="exam">{T("آزمون تعیین سطح فعالی وجود ندارد.", "No active placement exam.")}</Empty>
            )}
          </Panel>
        </div>
      )}
    </Query>
  );
}
