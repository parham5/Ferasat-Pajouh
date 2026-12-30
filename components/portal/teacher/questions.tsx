"use client";
import {MediaInput} from "../MediaInput";

import { useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiPost, apiPatch, apiDelete, useApi } from "@/lib/client/api";
import { Empty, } from "@/components/ui/kit";
import { FlashBar, Panel, Query, TableWrap, useAct, numText, type Rec } from "../ui";

const TYPES = ["MCQ", "MULTI", "TRUE_FALSE", "MATCHING", "FILL_BLANK", "SHORT_ANSWER", "ESSAY", "SPEAKING"] as const;
const SKILLS = ["READING", "WRITING", "SPEAKING", "LISTENING", "GRAMMAR", "VOCABULARY"] as const;
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
const LANGUAGES = ["en", "tr"] as const;

export function TeacherQuestions({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("teacher/questions");
  const createAct = useAct();
  const updateAct = useAct();
  const deleteAct = useAct();
  const [form, setForm] = useState({ languageCode: "en", levelCode: "A1", skill: "READING", type: "MCQ", category: "", difficulty: "MEDIUM", prompt: "", promptFa: "", options: "", correctAnswer: "", explanation: "", audioFileId: "", audioText: "", points: 10 });
  const [editId, setEditId] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    let options:unknown;
    let correctAnswer:unknown=form.correctAnswer;
    if (form.type==="MCQ" || form.type==="MULTI") {
      options={choices:form.options.split("\n").map(v=>v.trim()).filter(Boolean)};
      if(form.type==="MULTI")correctAnswer=form.correctAnswer.split(/[,،]/).map(v=>v.trim());
    } else if (form.type==="MATCHING") {
      const pairs=form.options.split("\n").filter(Boolean).map(line=>line.split("=").map(v=>v.trim()));
      const left=pairs.map(([text],i)=>({id:"l"+i,text}));
      const right=pairs.map(([,text],i)=>({id:"r"+i,text}));
      correctAnswer=Object.fromEntries(left.map((item,i)=>[item.id,right[i].id]));
      options={left,right:right.reverse()};
    } else if (form.type==="FILL_BLANK") correctAnswer=form.correctAnswer.split(/[,،]/).map(v=>v.trim());
    const payload = { ...form, options, correctAnswer, points: Number(form.points) || 10 };
    if (editId) {
      const ok = await updateAct.run(() => apiPatch(`teacher/questions/${editId}`, payload), T("سؤال به‌روزرسانی شد.", "Question updated."));
      if (ok) { setEditId(null); resetForm(); q.reload(); }
    } else {
      const ok = await createAct.run(() => apiPost("teacher/questions", payload), T("سؤال ثبت شد.", "Question created."));
      if (ok) { resetForm(); q.reload(); }
    }
  };

  const resetForm = () => setForm({ languageCode: "en", levelCode: "A1", skill: "READING", type: "MCQ", category: "", difficulty: "MEDIUM", prompt: "", promptFa: "", options: "", correctAnswer: "", explanation: "", audioFileId: "", audioText: "", points: 10 });

  const remove = async (id: string) => {
    if (!window.confirm(T("این سؤال حذف شود؟", "Delete this question?"))) return;
    const ok = await deleteAct.run(() => apiDelete(`teacher/questions/${id}`), T("سوال حذف شد.", "Question deleted."));
    if (ok) q.reload();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_26rem]">
      <div>
        <FlashBar act={createAct} locale={locale} />
        <FlashBar act={updateAct} locale={locale} />
        <FlashBar act={deleteAct} locale={locale} />
        <Panel title={editId ? T("ویرایش سؤال", "Edit question") : T("سؤال جدید", "New question")} lead={T("سوال را برای بانک سؤال‌های شخصی خود ثبت کنید تا در آزمون‌ها استفاده شود.", "Add a question to your personal question bank for use in exams.")}>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="q-lang">{T("زبان", "Language")}</label>
                <select id="q-lang" className="select" value={form.languageCode} onChange={(e) => setForm({ ...form, languageCode: e.target.value })}>
                  {LANGUAGES.map(l => <option key={l} value={l}>{l === "en" ? T("انگلیسی", "English") : T("ترکی استانبولی", "Turkish")}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="q-level">{T("سطح", "Level")}</label>
                <select id="q-level" className="select" value={form.levelCode} onChange={(e) => setForm({ ...form, levelCode: e.target.value })}>
                  {LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="q-skill">{T("مهارت", "Skill")}</label>
                <select id="q-skill" className="select" value={form.skill} onChange={(e) => setForm({ ...form, skill: e.target.value })}>
                  {SKILLS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="q-type">{T("نوع سؤال", "Question type")}</label>
                <select id="q-type" className="select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="q-difficulty">{T("سختی", "Difficulty")}</label>
                <select id="q-difficulty" className="select" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
                  <option value="EASY">{T("ساده", "Easy")}</option>
                  <option value="MEDIUM">{T("متوسط", "Medium")}</option>
                  <option value="HARD">{T("سخت", "Hard")}</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="q-points">{T("امتیاز", "Points")}</label>
                <input id="q-points" type="number" className="input" min={1} max={100} value={form.points} onChange={(e) => setForm({ ...form, points: Number(e.target.value) || 10 })} />
              </div>
              <div className="sm:col-span-3">
                <label className="label" htmlFor="q-category">{T("دسته‌بندی (اختیاری)", "Category (optional)")}</label>
                <input id="q-category" className="input" maxLength={80} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="q-prompt">{T("متن سؤال (انگلیسی)", "Prompt (English)")}</label>
              <textarea id="q-prompt" className="textarea" rows={3} required maxLength={3000} value={form.prompt} onChange={(e) => setForm({ ...form, prompt: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="q-prompt-fa">{T("متن سؤال (فارسی)", "Prompt (Persian)")}</label>
              <textarea id="q-prompt-fa" className="textarea" rows={2} maxLength={3000} value={form.promptFa} onChange={(e) => setForm({ ...form, promptFa: e.target.value })} />
            </div>
            {(form.type === "MCQ" || form.type === "MULTI" || form.type === "MATCHING") && (
              <div>
                <label className="label" htmlFor="q-options">{form.type==="MATCHING"?T("هر جفت در یک خط، با علامت =","One pair per line, separated by ="):T("گزینه‌ها (هر خط یک گزینه)", "Choices (one per line)")}</label>
                <textarea id="q-options" className="textarea" rows={4} value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} />
              </div>
            )}
            {(form.type === "MCQ" || form.type === "TRUE_FALSE" || form.type === "MULTI" || form.type === "FILL_BLANK") && (
              <div>
                <label className="label" htmlFor="q-correct">{T("پاسخ درست", "Correct answer")}</label>
                <input id="q-correct" className="input" value={form.correctAnswer} onChange={(e) => setForm({ ...form, correctAnswer: e.target.value })} />
              </div>
            )}
            <div>
              {form.skill==="LISTENING"&&<MediaInput locale={locale} purpose="listening" fileId={form.audioFileId} onSaved={audioFileId=>setForm(f=>({...f,audioFileId}))}/>}
              <label className="label" htmlFor="q-explanation">{T("توضیح پاسخ (اختیاری)", "Answer explanation (optional)")}</label>
              <textarea id="q-explanation" className="textarea" rows={2} maxLength={3000} value={form.explanation} onChange={(e) => setForm({ ...form, explanation: e.target.value })} />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn w-full" disabled={createAct.busy || updateAct.busy}>{editId ? T("ذخیرهٔ تغییرات", "Save changes") : T("ثبت سؤال", "Add question")}</button>
              {editId && <button type="button" className="btn btn-outline w-full" onClick={() => { setEditId(null); resetForm(); }}>{T("انصراف", "Cancel")}</button>}
            </div>
          </form>
        </Panel>
      </div>

      <div>
        <Query q={q} locale={locale}>
          {(d) => {
            const questions = d.questions ?? [];
            const filtered = questions;
            return (
              <Panel title={T("بانک سؤال‌ها", "Question bank")} pad={false}>
                {filtered.length ? (
                  <TableWrap>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>{T("متن", "Prompt")}</th>
                          <th>{T("نوع", "Type")}</th>
                          <th>{T("مهارت", "Skill")}</th>
                          <th>{T("سطح", "Level")}</th>
                          <th>{T("امتیاز", "Points")}</th>
                          <th className="text-right"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((qa: Rec) => (
                          <tr key={qa.id}>
                            <td>
                              <span className="block font-semibold truncate max-w-xs">{locale === "fa" && qa.promptFa ? qa.promptFa : qa.prompt}</span>
                            </td>
                            <td className="text-xs font-mono">{qa.type}</td>
                            <td className="text-xs">{qa.skill}</td>
                            <td className="text-xs font-mono">{qa.levelCode}</td>
                            <td className="text-xs font-mono">{numText(qa.points, locale)}</td>
                            <td className="text-right">
                              {editId === qa.id ? null : (
                                <button type="button" className="btn btn-sm btn-outline" onClick={() => {
                                  setEditId(qa.id);
                                  setForm({ ...form,...qa,category:qa.category??"",promptFa:qa.promptFa??"",explanation:qa.explanation??"",audioText:qa.audioText??"",
                                    options:qa.type==="MATCHING"?qa.options.left.map((l:Rec)=>l.text+"="+qa.options.right.find((r:Rec)=>r.id===qa.correctAnswer[l.id])?.text).join("\n"):(qa.options?.choices??[]).join("\n"),
                                    correctAnswer:Array.isArray(qa.correctAnswer)?qa.correctAnswer.join(", "):typeof qa.correctAnswer==="string"?qa.correctAnswer:"" });
                                }}>
                                  {T("ویرایش", "Edit")}
                                </button>
                              )}
                              <button type="button" className="btn btn-sm btn-outline" onClick={() => remove(qa.id)} disabled={deleteAct.busy}>{T("حذف", "Delete")}</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableWrap>
                ) : (
                  <div className="p-4"><Empty icon="help">{T("هیچ سوالی ثبت نشده است.", "No questions created.")}</Empty></div>
                )}
              </Panel>
            );
          }}
        </Query>
      </div>
    </div>
  );
}
