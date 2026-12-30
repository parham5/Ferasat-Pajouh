"use client";

import { useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiPost, apiPatch, useApi } from "@/lib/client/api";
import { Empty, StatusBadge } from "@/components/ui/kit";
import { FlashBar, Panel, Query, TableWrap, numText, useAct, type Rec } from "../ui";

const SKILLS = ["reading", "writing", "speaking", "listening"] as const;
const SKILL_LABELS: Record<string, [string, string]> = {
  reading: ["خواندن", "Reading"],
  writing: ["نوشتن", "Writing"],
  speaking: ["گفتار", "Speaking"],
  listening: ["شنیدن", "Listening"],
  grammar: ["دستور زبان", "Grammar"],
};

export function TeacherReportCards({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("teacher/report-cards");
  const createAct = useAct();
  const updateAct = useAct();
  const [form, setForm] = useState({ studentId: "", classId: "", termLabelFa: "", termLabelEn: "", reading: 0, writing: 0, speaking: 0, listening: 0, grammar: null as number | null, weaknesses: "", teacherComment: "", status: "DRAFT" as "DRAFT" | "PUBLISHED" });
  const [editId, setEditId] = useState<string | null>(null);

  const overall = (f: typeof form) => Math.round((f.reading+f.writing+f.speaking+f.listening)/4);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const payload = { ...form, grammar: form.grammar, weaknesses: form.weaknesses, teacherComment: form.teacherComment };
    if (editId) {
      const ok = await updateAct.run(() => apiPatch(`teacher/report-cards/${editId}`, payload), T("کارنامه به‌روزرسانی شد.", "Report card updated."));
      if (ok) { setEditId(null); setForm({ studentId: "", classId: "", termLabelFa: "", termLabelEn: "", reading: 0, writing: 0, speaking: 0, listening: 0, grammar: null as number | null, weaknesses: "", teacherComment: "", status: "DRAFT" }); q.reload(); }
    } else {
      const ok = await createAct.run(() => apiPost("teacher/report-cards", payload), T("کارنامه ثبت شد.", "Report card created."));
      if (ok) { setForm({ studentId: "", classId: "", termLabelFa: "", termLabelEn: "", reading: 0, writing: 0, speaking: 0, listening: 0, grammar: null as number | null, weaknesses: "", teacherComment: "", status: "DRAFT" }); q.reload(); }
    }
  };

  const cancelEdit = () => { setEditId(null); setForm({ studentId: "", classId: "", termLabelFa: "", termLabelEn: "", reading: 0, writing: 0, speaking: 0, listening: 0, grammar: null as number | null, weaknesses: "", teacherComment: "", status: "DRAFT" }); };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div>
        <FlashBar act={createAct} locale={locale} />
        <FlashBar act={updateAct} locale={locale} />
        <Panel title={editId ? T("ویرایش کارنامه", "Edit report card") : T("کارنامه جدید", "New report card")} lead={T("نمرهٔ مهارت‌ها و نظر مدرس را برای دانش‌آموز ثبت کنید.", "Record skill scores and teacher comments for a student.")}>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="rc-student">{T("دانش‌آموز", "Student")}</label>
                <select id="rc-student" className="select" required value={form.studentId} onChange={(e) => setForm({ ...form, classId:"",studentId: e.target.value })}>
                  <option value="">{T("انتخاب دانش‌آموز…", "Select student…")}</option>
                  {(q.data?.enrollments ?? []).filter((entry:Rec,i:number,all:Rec[])=>all.findIndex(other=>other.studentId===entry.studentId)===i).map((e: Rec) => (
                    <option key={e.studentId} value={e.studentId}>{e.student?.firstName} {e.student?.lastName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="rc-class">{T("کلاس", "Class")}</label>
                <select id="rc-class" className="select" required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}>
                  <option value="">{T("انتخاب کلاس…", "Select class…")}</option>
                  {(q.data?.classes ?? []).filter((c:Rec)=>!form.studentId||q.data?.enrollments.some((e:Rec)=>e.classId===c.id&&e.studentId===form.studentId)).map((c: Rec) => (
                    <option key={c.id} value={c.id}>{c.code} — {locale === "fa" ? c.course?.titleFa : c.course?.titleEn}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="rc-term-fa">{T("عنوان ترم (فارسی)", "Term label (Persian)")}</label>
              <input id="rc-term-fa" className="input" required maxLength={120} value={form.termLabelFa} onChange={(e) => setForm({ ...form, termLabelFa: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="rc-term-en">{T("عنوان ترم (انگلیسی)", "Term label (English)")}</label>
              <input id="rc-term-en" className="input" required maxLength={120} value={form.termLabelEn} onChange={(e) => setForm({ ...form, termLabelEn: e.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {SKILLS.map((k) => (
                <div key={k}>
                  <label htmlFor={k} className="label block text-xs mb-1">{T(SKILL_LABELS[k][0], SKILL_LABELS[k][1])}</label>
                  <input id={k} type="number" className="input" min={0} max={100} value={form[k as keyof typeof form] as number} onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) || 0 })} />
                </div>
              ))}
              <div>
                <label htmlFor="grammar" className="label block text-xs mb-1">{T(SKILL_LABELS.grammar[0], SKILL_LABELS.grammar[1])}</label>
                <input id="grammar" type="number" className="input" min={0} max={100} value={form.grammar ?? ""} onChange={(e) => setForm({ ...form, grammar: e.target.value ? Number(e.target.value) : null })} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="rc-weaknesses">{T("نقاط ضعف (اختیاری)", "Weaknesses (optional)")}</label>
                <textarea id="rc-weaknesses" className="textarea" rows={2} maxLength={2000} value={form.weaknesses} onChange={(e) => setForm({ ...form, weaknesses: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="rc-comment">{T("نظر مدرس (اختیاری)", "Teacher comment (optional)")}</label>
                <textarea id="rc-comment" className="textarea" rows={3} maxLength={2000} value={form.teacherComment} onChange={(e) => setForm({ ...form, teacherComment: e.target.value })} />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="label text-sm" htmlFor="rc-status">{T("وضعیت","Status")}</label>
              <select id="rc-status" className="select" value={String(form.status)} onChange={(e) => setForm({ ...form, status: e.target.value as "DRAFT" | "PUBLISHED" })}>
                <option value="DRAFT">{T("پیش‌نویس", "Draft")}</option>
                <option value="PUBLISHED">{T("منتشرشده", "Published")}</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn w-full" disabled={createAct.busy || updateAct.busy}>{editId ? T("ذخیرهٔ تغییرات", "Save changes") : T("ثبت کارنامه", "Add report card")}</button>
              {editId && <button type="button" className="btn btn-outline w-full" onClick={cancelEdit}>{T("انصراف", "Cancel")}</button>}
            </div>
            <div className="mt-2 pt-2 border-t" style={{ borderColor: "var(--line)" }}>
              <p className="text-sm font-semibold">{T("نمرهٔ کلی: ", "Overall: ")} <span className="font-mono font-bold">{overall(form)} / 100</span></p>
            </div>
          </form>
        </Panel>
      </div>

      <div>
        <Query q={q} locale={locale}>
          {(d) => {
            const reportCards = d.reportCards ?? [];
            return (
              <Panel title={T("فهرست کارنامه‌ها", "Report card list")} pad={false}>
                {reportCards.length ? (
                  <TableWrap>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>{T("دانش‌آموز", "Student")}</th>
                          <th>{T("ترم", "Term")}</th>
                          <th>{T("کلاس", "Class")}</th>
                          <th>{T("نمرهٔ کلی", "Overall")}</th>
                          <th>{T("وضعیت", "Status")}</th>
                          <th className="text-right"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportCards.map((r: Rec) => (
                          <tr key={r.id}>
                            <td>{r.student?.firstName} {r.student?.lastName}</td>
                            <td>{locale === "fa" ? r.termLabelFa : r.termLabelEn}</td>
                            <td>{r.class?.code}</td>
                            <td className="font-mono">{numText(r.overall, locale)} / 100</td>
                            <td><StatusBadge status={r.status} locale={locale} /></td>
                            <td className="text-right">
                              {editId === r.id ? null : (
                                <button type="button" className="btn btn-sm btn-outline" onClick={() => {
                                  setEditId(r.id);
                                  setForm({ studentId: r.studentId, classId: r.classId, termLabelFa: r.termLabelFa, termLabelEn: r.termLabelEn, reading: r.reading, writing: r.writing, speaking: r.speaking, listening: r.listening, grammar: r.grammar ?? null, weaknesses: r.weaknesses || "", teacherComment: r.teacherComment || "", status: r.status });
                                }}>
                                  {T("ویرایش", "Edit")}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableWrap>
                ) : (
                  <div className="p-4"><Empty icon="chart">{T("هیچ کارنامه‌ای ثبت نشده است.", "No report cards.")}</Empty></div>
                )}
              </Panel>
            );
          }}
        </Query>
      </div>
    </div>
  );
}
