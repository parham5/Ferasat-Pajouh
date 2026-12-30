"use client";

import { useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiPost, apiPatch, apiDelete, useApi } from "@/lib/client/api";
import { Empty, StatusBadge } from "@/components/ui/kit";
import { portalHref } from "@/components/site/paths";
import { FlashBar, Panel, Query, TableWrap, dateText, numText, useAct, toDateInput, type Rec } from "../ui";

export function TeacherAssignments({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("teacher/assignments");
  const createAct = useAct();
  const updateAct = useAct();
  const deleteAct = useAct();
  const [form, setForm] = useState({ classId: "", title: "", description: "", dueAt: "", maxScore: 100, allowFile: true, isPublished: false });
  const [editId, setEditId] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const payload = { ...form, dueAt: new Date(form.dueAt).toISOString() };
    if (editId) {
      const ok = await updateAct.run(() => apiPatch(`teacher/assignments/${editId}`, payload), T("تکلیف به‌روزرسانی شد.", "Assignment updated."));
      if (ok) { setEditId(null); setForm({ classId: "", title: "", description: "", dueAt: "", maxScore: 100, allowFile: true, isPublished: false }); q.reload(); }
    } else {
      const ok = await createAct.run(() => apiPost("teacher/assignments", payload), T("تکلیف ثبت شد و دانش‌آموزان مطلع شدند.", "Assignment created and students notified."));
      if (ok) { setForm({ classId: "", title: "", description: "", dueAt: "", maxScore: 100, allowFile: true, isPublished: false }); q.reload(); }
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm(T("این تکلیف حذف شود؟", "Delete this assignment?"))) return;
    const ok = await deleteAct.run(() => apiDelete(`teacher/assignments/${id}`), T("تکلیف حذف شد.", "Assignment deleted."));
    if (ok) q.reload();
  };

  const cancelEdit = () => { setEditId(null); setForm({ classId: "", title: "", description: "", dueAt: "", maxScore: 100, allowFile: true, isPublished: false }); };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div>
        <FlashBar act={createAct} locale={locale} />
        <FlashBar act={updateAct} locale={locale} />
        <FlashBar act={deleteAct} locale={locale} />
        <Panel title={editId ? T("ویرایش تکلیف", "Edit assignment") : T("تکلیف جدید", "New assignment")} lead={T("تکلیف را برای یکی از کلاس‌های خود ثبت کنید. دانش‌آموزان می‌توانند پاسخ خود را تحویل دهند.", "Create an assignment for one of your classes. Students can submit their work.")}>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="label" htmlFor="assign-class">{T("کلاس", "Class")}</label>
              <select id="assign-class" className="select" required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}>
                <option value="">{T("انتخاب کلاس…", "Select class…")}</option>
                {(q.data?.classes ?? []).map((c: Rec) => (
                  <option key={c.id} value={c.id}>{c.code} — {locale === "fa" ? c.course?.titleFa : c.course?.titleEn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="assign-title">{T("عنوان", "Title")}</label>
              <input id="assign-title" className="input" required maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="assign-desc">{T("توضیحات", "Description")}</label>
              <textarea id="assign-desc" className="textarea" rows={3} maxLength={5000} required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="assign-due">{T("مهلت تحویل", "Due date")}</label>
                <input id="assign-due" type="datetime-local" className="input" required value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="assign-max">{T("نمرهٔ کامل", "Max score")}</label>
                <input id="assign-max" type="number" className="input" min={1} max={100} value={form.maxScore} onChange={(e) => setForm({ ...form, maxScore: Number(e.target.value) || 100 })} />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input id="assign-allow-file" type="checkbox" className="size-4 accent-[var(--color-orange)]" checked={form.allowFile} onChange={(e) => setForm({ ...form, allowFile: e.target.checked })} />
              <label className="text-sm" htmlFor="assign-allow-file">{T("پیوست فایل مجاز", "File attachment allowed")}</label>
            </div>
            <div className="flex items-center gap-2">
              <input id="assign-published" type="checkbox" className="size-4 accent-[var(--color-orange)]" checked={form.isPublished} onChange={(e) => setForm({ ...form, isPublished: e.target.checked })} />
              <label className="text-sm" htmlFor="assign-published">{T("வینabled", "Published")}</label>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn w-full" disabled={createAct.busy || updateAct.busy}>{editId ? T("ذخیرهٔ تغییرات", "Save changes") : T("ثبت تکلیف", "Add assignment")}</button>
              {editId && <button type="button" className="btn btn-outline w-full" onClick={cancelEdit}>{T("انصراف", "Cancel")}</button>}
            </div>
          </form>
        </Panel>
      </div>

      <div>
        <Query q={q} locale={locale}>
          {(d) => {
            const assignments = d.assignments ?? [];
            return (
              <Panel title={T("فهرست تکالیف", "Assignment list")} pad={false}>
                {assignments.length ? (
                  <TableWrap>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>{T("عنوان", "Title")}</th>
                          <th>{T("کلاس", "Class")}</th>
                          <th>{T("مهلت", "Due")}</th>
                          <th>{T("نمرهٔ کامل", "Max score")}</th>
                          <th>{T("تحویل‌ها", "Submissions")}</th>
                          <th>{T("وضعیت", "Status")}</th>
                          <th className="text-right"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {assignments.map((a: Rec) => {
                          const count = (a as Rec & { _count?: { submissions?: number } })._count?.submissions ?? 0;
                          return (
                            <tr key={a.id}>
                              <td>
                                <span className="block font-semibold">{a.title}</span>
                                <span className="text-xs muted">{a.description}</span>
                              </td>
                              <td>{a.class?.code}</td>
                              <td>{dateText(a.dueAt, locale)}</td>
                              <td className="font-mono text-xs">{numText(a.maxScore, locale)}</td>
                              <td className="font-mono text-xs">{count}</td>
                              <td><StatusBadge status={a.isPublished ? "PUBLISHED" : "DRAFT"} locale={locale} /></td>
                              <td className="text-right">
                                <a className="btn btn-sm btn-outline" href={portalHref(locale, "TEACHER", `assignments/${a.id}`)}>
                                  {T("بررسی پاسخ‌ها", "Review submissions")}
                                </a>
                                {editId === a.id ? null : (
                                  <button type="button" className="btn btn-sm btn-outline" onClick={() => { setEditId(a.id); setForm({ classId: a.classId, title: a.title, description: a.description, dueAt: toDateInput(a.dueAt), maxScore: a.maxScore, allowFile: a.allowFile, isPublished: a.isPublished }); }}>
                                    {T("ویرایش", "Edit")}
                                  </button>
                                )}
                                <button type="button" className="btn btn-sm btn-outline" onClick={() => remove(a.id)} disabled={deleteAct.busy}>{T("حذف", "Delete")}</button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </TableWrap>
                ) : (
                  <div className="p-4"><Empty icon="task">{T("هیچ تکلیفی ثبت نشده است.", "No assignments created.")}</Empty></div>
                )}
              </Panel>
            );
          }}
        </Query>
      </div>
    </div>
  );
}
