"use client";

import { useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiPost, apiPatch, useApi } from "@/lib/client/api";
import { Empty, } from "@/components/ui/kit";
import { portalHref } from "@/components/site/paths";
import { FlashBar, Panel, Query, TableWrap, numText, useAct, type Rec } from "../ui";

const localDate=(iso:string)=>{const date=new Date(iso);return new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,16)};
const KINDS = ["QUIZ", "PLACEMENT", "ACHIEVEMENT", "TERM"] as const;
const MODES = ["FIXED", "RANDOMIZED", "ADAPTIVE"] as const;
const LANGUAGES = ["en", "tr"] as const;
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export function TeacherExams({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("teacher/exams");
  const createAct = useAct();
  const publishAct = useAct();
  const [form, setForm] = useState({ title: "", description: "", languageCode: "en", levelCode: "A1", kind: "QUIZ", mode: "FIXED", classId: "", durationMinutes: 60, passScore: 60, questionCount: 1, availableFrom: "", availableUntil: "", shuffleQuestions: false, shuffleOptions: false, maxAttempts: 1, showResults: "MANUAL", questionIds: "" });
  const [editId, setEditId] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const questionList = form.questionIds.split(",").filter((s: string) => s.trim()).map((id: string) => ({ questionId: id.trim(), points: undefined, order: undefined }));
    const payload = { ...form, questions: questionList, availableFrom: form.availableFrom ? new Date(form.availableFrom).toISOString() : null, availableUntil: form.availableUntil ? new Date(form.availableUntil).toISOString() : null, questionCount: form.mode==="FIXED"?null:Number(form.questionCount), passScore: Number(form.passScore) };
    if (editId) {
      const ok = await publishAct.run(() => apiPatch(`teacher/exams/${editId}`, payload), T("آزمون به‌روزرسانی شد.", "Exam updated."));
      if (ok) { setEditId(null); resetForm(); q.reload(); }
    } else {
      const ok = await createAct.run(() => apiPost("teacher/exams", payload), T("آزمون ثبت شد.", "Exam created."));
      if (ok) { resetForm(); q.reload(); }
    }
  };

  const resetForm = () => setForm({ title: "", description: "", languageCode: "en", levelCode: "A1", kind: "QUIZ", mode: "FIXED", classId: "", durationMinutes: 60, passScore: 60, questionCount: 1, availableFrom: "", availableUntil: "", shuffleQuestions: false, shuffleOptions: false, maxAttempts: 1, showResults: "MANUAL", questionIds: "" });

  const togglePublish = async (examId: string, isPublished: boolean) => {
    const ok = await publishAct.run(() => apiPost(`teacher/exams/${examId}/publish`, { isPublished: !isPublished }), T("وضعیت انتشار آزمون تغییر کرد.", "Exam publication status changed."));
    if (ok) q.reload();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div>
        <FlashBar act={createAct} locale={locale} />
        <FlashBar act={publishAct} locale={locale} />
        <Panel title={editId ? T("ویرایش آزمون", "Edit exam") : T("آزمون جدید", "New exam")} lead={T("آزمون را برای کلاس یا تعیین سطح سراسری ایجاد کنید و سوالات را از بانک سؤال خود انتخاب کنید.", "Create an exam for a class or academy-wide and select questions from your question bank.")}>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="label" htmlFor="exam-title">{T("عنوان", "Title")}</label>
              <input id="exam-title" className="input" required maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="exam-desc">{T("توضیحات", "Description")}</label>
              <textarea id="exam-desc" className="textarea" rows={2} maxLength={3000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="label" htmlFor="exam-lang">{T("زبان", "Language")}</label>
                <select id="exam-lang" className="select" value={form.languageCode} onChange={(e) => setForm({ ...form, languageCode: e.target.value })}>
                  {LANGUAGES.map(l => <option key={l} value={l}>{l === "en" ? T("انگلیسی", "English") : T("ترکی", "Turkish")}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="exam-level">{T("سطح", "Level")}</label>
                <select id="exam-level" className="select" value={form.levelCode} onChange={(e) => setForm({ ...form, levelCode: e.target.value })}>
                  {LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="exam-kind">{T("نوع", "Kind")}</label>
                <select id="exam-kind" className="select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                  {KINDS.map(k => <option key={k} value={k}>{k}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="exam-mode">{T("روش", "Mode")}</label>
                <select id="exam-mode" className="select" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
                  {MODES.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="exam-duration">{T("مدت (دقیقه)", "Duration (min)")}</label>
                <input id="exam-duration" type="number" className="input" min={1} max={300} value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) || 60 })} />
              </div>
              <div>
                <label className="label" htmlFor="exam-pass">{T("نمرهٔ قبولی", "Pass score")}</label>
                <input id="exam-pass" type="number" className="input" min={0} max={100} value={form.passScore} onChange={(e) => setForm({ ...form, passScore: Number(e.target.value) || 60 })} />
              </div>
              <div>
                <label className="label" htmlFor="exam-max-attempts">{T("حداکثر تلاش", "Max attempts")}</label>
                <input id="exam-max-attempts" type="number" className="input" min={1} max={20} value={form.maxAttempts} onChange={(e) => setForm({ ...form, maxAttempts: Number(e.target.value) || 1 })} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="exam-class">{T("کلاس","Class")}</label>
              <select id="exam-class" className="select" value={form.classId??""} required={form.kind!=="PLACEMENT"} onChange={e=>setForm({...form,classId:e.target.value})}>
                <option value="">—</option>
                {q.data?.classes.map((c:Rec)=><option key={c.id} value={c.id}>{c.code}</option>)}
              </select>
              <fieldset className="mt-4 max-h-64 overflow-auto">
                <legend className="label">{T("انتخاب از بانک سؤال","Select questions")}</legend>
                {q.data?.questions.map((item:Rec)=><label key={item.id} className="flex items-start gap-2 py-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={form.questionIds.split(",").includes(item.id)}
                    onChange={e=>{const ids=new Set(form.questionIds.split(",").filter(Boolean));if(e.target.checked)ids.add(item.id);else ids.delete(item.id);setForm({...form,questionIds:[...ids].join(",")})}}/>
                  <span>{item.levelCode} · {item.prompt}</span>
                </label>)}
              </fieldset>
              {form.mode!=="FIXED"&&<label>{T("تعداد سؤال","Question count")}<input className="input" type="number" min={1} required value={form.questionCount??1} onChange={e=>setForm({...form,questionCount:Number(e.target.value)})}/></label>}
              <label>{T("انتشار نتیجه","Results")}<select className="select" value={form.showResults} onChange={e=>setForm({...form,showResults:e.target.value})}>
                <option value="MANUAL">{T("با تأیید مدرس","Manual")}</option><option value="IMMEDIATELY">{T("بلافاصله","Immediately")}</option><option value="AFTER_CLOSE">{T("پس از پایان","After close")}</option>
              </select></label>
              {(["availableFrom","availableUntil"] as const).map(key=><label key={key}>{key==="availableFrom"?T("شروع","Opens"):T("پایان","Closes")}<input className="input" type="datetime-local" value={form[key]} required={key==="availableUntil"&&form.showResults==="AFTER_CLOSE"} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
            </div>
            <div className="flex items-center gap-2">
              <input id="exam-shuffle-q" type="checkbox" className="size-4 accent-[var(--color-orange)]" checked={form.shuffleQuestions} onChange={(e) => setForm({ ...form, shuffleQuestions: e.target.checked })} />
              <label className="text-sm" htmlFor="exam-shuffle-q">{T("ترکیب سوالات", "Shuffle questions")}</label>
            </div>
            <div className="flex items-center gap-2">
              <input id="exam-published" type="checkbox" className="size-4 accent-[var(--color-orange)]" checked={false} onChange={() => {}} />
              <label className="text-sm" htmlFor="exam-published">{T("வینabled در لحظه ثبت", "Publish on create")}</label>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn w-full" disabled={createAct.busy || publishAct.busy}>{editId ? T("ذخیرهٔ تغییرات", "Save changes") : T("ثبت آزمون", "Add exam")}</button>
              {editId && <button type="button" className="btn btn-outline w-full" onClick={() => { setEditId(null); resetForm(); }}>{T("انصراف", "Cancel")}</button>}
            </div>
          </form>
        </Panel>
      </div>

      <div>
        <Query q={q} locale={locale}>
          {(d) => {
            const exams = d.exams ?? [];
            const questions = d.questions ?? [];
            return (
              <Panel title={T("فهرست آزمون‌ها", "Exam list")} pad={false}>
                {exams.length ? (
                  <TableWrap>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>{T("عنوان", "Title")}</th>
                          <th>{T("نوع و روش", "Kind & mode")}</th>
                          <th>{T("زبان و سطح", "Language & level")}</th>
                          <th>{T("مدت", "Duration")}</th>
                          <th>{T("تلاش‌ها", "Attempts")}</th>
                          <th>{T("وضعیت", "Status")}</th>
                          <th className="text-right"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {exams.map((e: Rec) => {
                          const count = (e as Rec & { _count?: { attempts?: number } })._count?.attempts ?? 0;
                          return (
                            <tr key={e.id}>
                              <td>
                                <span className="block font-semibold">{e.title}</span>
                                <span className="text-xs muted">{e.description}</span>
                              </td>
                              <td>{e.kind} · {e.mode}</td>
                              <td>{e.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی", "Turkish")} · {e.levelCode}</td>
                              <td className="font-mono text-xs">{numText(e.durationMinutes, locale)}</td>
                              <td className="font-mono text-xs">{count}</td>
                              <td>
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs border ${e.isPublished ? "border-[var(--color-turquoise)] bg-[var(--color-turquoise)]/10 text-[var(--color-turquoise-deep)]" : "border-[var(--line)] bg-transparent text-[var(--muted)]"}`}>
                                  {e.isPublished ? T("منتشرشده", "Published") : T("پیش‌نویس", "Draft")}
                                </span>
                              </td>
                              <td className="text-right">
                                <button type="button" className="btn btn-sm btn-outline" onClick={() => togglePublish(e.id, e.isPublished)} disabled={publishAct.busy}>
                                  {e.isPublished ? T("لغو انتشار", "Unpublish") : T("انتشار", "Publish")}
                                </button>
                                <a className="btn btn-sm btn-outline" href={portalHref(locale, "TEACHER", `exams/${e.id}`)}>
                                  {T("مشاهدهٔ تلاش‌ها", "View attempts")}
                                </a>
                                {editId === e.id ? null : (
                                  <button type="button" className="btn btn-sm btn-outline" onClick={() => {
                                    setEditId(e.id);
                                    setForm({ ...form, ...e, questionIds: (e as Rec & { questions?: Rec[] }).questions?.map((qq: Rec) => qq.questionId).join(",") || "", availableFrom: e.availableFrom ? localDate(e.availableFrom) : "", availableUntil: e.availableUntil ? localDate(e.availableUntil) : "" });
                                  }}>
                                    {T("ویرایش", "Edit")}
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </TableWrap>
                ) : (
                  <div className="p-4"><Empty icon="exam">{T("هیچ آزمونی ثبت نشده است.", "No exams created.")}</Empty></div>
                )}
                <div className="mt-4">
                  <p className="text-xs font-semibold mb-2">{T("بانک سؤال‌های شما", "Your question bank")}</p>
                  <div className="grid gap-2 sm:grid-cols-4">
                    {questions.map((qq: Rec) => (
                      <span key={qq.id} className="badge cursor-help" title={qq.prompt}>{qq.prompt.slice(0, 40)}{qq.prompt.length > 40 ? "…" : ""}</span>
                    ))}
                  </div>
                </div>
              </Panel>
            );
          }}
        </Query>
      </div>
    </div>
  );
}
