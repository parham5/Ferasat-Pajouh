"use client";

import { useState, useEffect, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiPost, apiPatch, apiDelete, useApi } from "@/lib/client/api";
import { Empty, StatusBadge } from "@/components/ui/kit";
import { FlashBar, Panel, Query, TableWrap, useAct, type Rec } from "../ui";

export function TeacherBooks({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("teacher/books");
  const createAct = useAct();
  const updateAct = useAct();
  const deleteAct = useAct();
  const [form, setForm] = useState({ titleFa: "", titleEn: "", languageCode: "en" as "en" | "tr", levelCode: "A1", descriptionFa: "", descriptionEn: "", isbn: "", isActive: true });
  const [editId, setEditId] = useState<string | null>(null);

  useEffect(() => {
    if (editId && q.data?.books) {
      const existing = q.data.books.find((b: Rec) => b.id === editId);
      if (existing) {
        setForm({ titleFa: existing.titleFa || "", titleEn: existing.titleEn || "", languageCode: existing.languageCode, levelCode: existing.levelCode, descriptionFa: existing.descriptionFa || "", descriptionEn: existing.descriptionEn || "", isbn: existing.isbn || "", isActive: existing.isActive });
      }
    }
  }, [editId, q.data]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const payload = { ...form, descriptionFa: form.descriptionFa, descriptionEn: form.descriptionEn, isbn: form.isbn };
    if (editId) {
      const ok = await updateAct.run(() => apiPatch(`teacher/books/${editId}`, payload), T("کتاب به‌روزرسانی شد.", "Book updated."));
      if (ok) { setEditId(null); setForm({ titleFa: "", titleEn: "", languageCode: "en", levelCode: "A1", descriptionFa: "", descriptionEn: "", isbn: "", isActive: true }); q.reload(); }
    } else {
      const ok = await createAct.run(() => apiPost("teacher/books", payload), T("کتاب ثبت شد.", "Book created."));
      if (ok) { setForm({ titleFa: "", titleEn: "", languageCode: "en", levelCode: "A1", descriptionFa: "", descriptionEn: "", isbn: "", isActive: true }); q.reload(); }
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm(T("این کتاب حذف شود؟", "Delete this book?"))) return;
    const ok = await deleteAct.run(() => apiDelete(`teacher/books/${id}`), T("کتاب حذف شد.", "Book deleted."));
    if (ok) q.reload();
  };

  const cancelEdit = () => { setEditId(null); setForm({ titleFa: "", titleEn: "", languageCode: "en", levelCode: "A1", descriptionFa: "", descriptionEn: "", isbn: "", isActive: true }); };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div>
        <FlashBar act={createAct} locale={locale} />
        <FlashBar act={updateAct} locale={locale} />
        <FlashBar act={deleteAct} locale={locale} />
        <Panel title={editId ? T("ویرایش کتاب", "Edit book") : T("ثبت کتاب جدید", "Add new book")} lead={T("کتاب‌های دوره‌ای را ثبت کنید تا در منابع کلاس‌ها قابل استفاده باشند.", "Register course books so they can be used in class resources.")}>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="label" htmlFor="book-title-fa">{T("عنوان (فارسی)", "Title (Persian)")}</label>
              <input id="book-title-fa" className="input" required maxLength={160} value={form.titleFa} onChange={(e) => setForm({ ...form, titleFa: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="book-title-en">{T("عنوان (انگلیسی)", "Title (English)")}</label>
              <input id="book-title-en" className="input" required maxLength={160} value={form.titleEn} onChange={(e) => setForm({ ...form, titleEn: e.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="book-lang">{T("زبان", "Language")}</label>
                <select id="book-lang" className="select" value={form.languageCode} onChange={(e) => setForm({ ...form, languageCode: e.target.value as "en" | "tr" })}>
                  <option value="en">{T("انگلیسی", "English")}</option>
                  <option value="tr">{T("ترکی استانبولی", "Istanbul Turkish")}</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="book-level">{T("سطح", "Level")}</label>
                <select id="book-level" className="select" value={form.levelCode} onChange={(e) => setForm({ ...form, levelCode: e.target.value })}>
                  {["A1","A2","B1","B2","C1","C2"].map(l => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="book-isbn">{T("شماره ISBN (اختیاری)", "ISBN (optional)")}</label>
              <input id="book-isbn" className="input" dir="ltr" maxLength={30} value={form.isbn} onChange={(e) => setForm({ ...form, isbn: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="book-desc-fa">{T("توضیحات (فارسی)", "Description (Persian)")}</label>
              <textarea id="book-desc-fa" className="textarea" rows={2} maxLength={2000} value={form.descriptionFa} onChange={(e) => setForm({ ...form, descriptionFa: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="book-desc-en">{T("توضیحات (انگلیسی)", "Description (English)")}</label>
              <textarea id="book-desc-en" className="textarea" rows={2} maxLength={2000} value={form.descriptionEn} onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })} />
            </div>
            <div className="flex items-center gap-2">
              <input id="book-active" type="checkbox" className="size-4 accent-[var(--color-orange)]" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              <label className="text-sm" htmlFor="book-active">{T("فعال", "Active")}</label>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn w-full" disabled={createAct.busy || updateAct.busy}>{editId ? T("ذخیرهٔ تغییرات", "Save changes") : T("ثبت کتاب", "Add book")}</button>
              {editId && <button type="button" className="btn btn-outline w-full" onClick={cancelEdit}>{T("انصراف", "Cancel")}</button>}
            </div>
          </form>
        </Panel>
      </div>

      <div>
        <Query q={q} locale={locale}>
          {(d) => {
            const levels = (d.levels ?? []) as Rec[];
            const books = (d.books ?? []).filter((b: Rec) => {
              if (!form.languageCode || !form.levelCode) return true;
              return b.languageCode === form.languageCode && b.levelCode === form.levelCode;
            });
            const levelLabel = levels.find((l: Rec) => l.languageCode === form.languageCode && l.levelCode === form.levelCode);
            return (
              <Panel title={T("فهرست کتاب‌ها", "Book list")} lead={levelLabel ? `${levelLabel.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی", "Turkish")} · ${levelLabel.levelCode}` : T("کلیه کتاب‌ها", "All books")} pad={false}>
                {books.length ? (
                  <TableWrap>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>{T("عنوان", "Title")}</th>
                          <th>{T("زبان و سطح", "Language & level")}</th>
                          <th>{T("ISBN", "ISBN")}</th>
                          <th>{T("وضعیت", "Status")}</th>
                          <th className="text-right"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {books.map((b: Rec) => (
                          <tr key={b.id}>
                            <td>
                              <span className="block font-semibold">{locale === "fa" ? b.titleFa : b.titleEn}</span>
                              {(b.descriptionFa || b.descriptionEn) && <span className="text-xs muted">{locale === "fa" ? b.descriptionFa : b.descriptionEn}</span>}
                            </td>
                            <td>{b.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی", "Turkish")} · {b.levelCode}</td>
                            <td className="font-mono text-xs">{b.isbn ?? "—"}</td>
                            <td><StatusBadge status={b.isActive ? "ACTIVE" : "CANCELLED"} locale={locale} /></td>
                            <td className="text-right">
                              <button type="button" className="btn btn-sm btn-outline" onClick={() => { setEditId(b.id); }}>{T("ویرایش", "Edit")}</button>
                              <button type="button" className="btn btn-sm btn-outline" onClick={() => remove(b.id)} disabled={deleteAct.busy}>{T("حذف", "Delete")}</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableWrap>
                ) : (
                  <div className="p-4"><Empty icon="book">{T("هیچ کتابی برای این زبان و سطح ثبت نشده است.", "No books for this language and level.")}</Empty></div>
                )}
              </Panel>
            );
          }}
        </Query>
      </div>
    </div>
  );
}
