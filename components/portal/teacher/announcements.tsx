"use client";

import { useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiPost, useApi } from "@/lib/client/api";
import { Empty, } from "@/components/ui/kit";
import { FlashBar, Panel, TableWrap, dateText, useAct, type Rec } from "../ui";

export function TeacherAnnouncements({ locale, id }: { locale: Locale; id?: string }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>(id ? `teacher/classes/${id}` : null);
  const createAct = useAct();
  const [form, setForm] = useState({ titleFa: "", titleEn: "", bodyFa: "", bodyEn: "" });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const targetId = id;
    if (!targetId) return;
    const ok = await createAct.run(() => apiPost(`teacher/classes/${targetId}/announcements`, form), T("اطلاعیه ثبت شد و دانش‌آموزان مطلع شدند.", "Announcement created and students notified."));
    if (ok) {
      setForm({ titleFa: "", titleEn: "", bodyFa: "", bodyEn: "" });
      q.reload();
    }
  };

  return (
    <div>
      <Panel title={T("اطلاعیه‌های کلاس", "Class announcements")} lead={T("اطلاعیه‌ای برای دانش‌آموزان این کلاس ثبت کنید.", "Post an announcement for students in this class.")}>
        <FlashBar act={createAct} locale={locale} />
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="label" htmlFor="ann-title-fa">{T("عنوان (فارسی)", "Title (Persian)")}</label>
            <input id="ann-title-fa" className="input" required maxLength={160} value={form.titleFa} onChange={(e) => setForm({ ...form, titleFa: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="ann-title-en">{T("عنوان (انگلیسی)", "Title (English)")}</label>
            <input id="ann-title-en" className="input" required maxLength={160} value={form.titleEn} onChange={(e) => setForm({ ...form, titleEn: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="ann-body-fa">{T("متن (فارسی)", "Body (Persian)")}</label>
            <textarea id="ann-body-fa" className="textarea" rows={3} required maxLength={3000} value={form.bodyFa} onChange={(e) => setForm({ ...form, bodyFa: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="ann-body-en">{T("متن (انگلیسی)", "Body (English)")}</label>
            <textarea id="ann-body-en" className="textarea" rows={3} maxLength={3000} value={form.bodyEn} onChange={(e) => setForm({ ...form, bodyEn: e.target.value })} />
          </div>
          <button type="submit" className="btn w-full" disabled={createAct.busy}>{T("ثبت اطلاعیه", "Post announcement")}</button>
        </form>
      </Panel>

      {id && (
        <Panel title={T("فهرست اطلاعیه‌ها", "Announcement list")} pad={false}>
          {q.data ? (
            q.data.announcements?.length ? (
              <TableWrap>
                <table className="table">
                  <thead>
                    <tr>
                      <th>{T("عنوان", "Title")}</th>
                      <th>{T("متن", "Body")}</th>
                      <th>{T("تاریخ", "Date")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.announcements.map((a: Rec) => (
                      <tr key={a.id}>
                        <td>{locale === "fa" ? a.titleFa : a.titleEn}</td>
                        <td className="max-w-xs whitespace-pre-line">{locale === "fa" ? a.bodyFa : a.bodyEn}</td>
                        <td>{dateText(a.createdAt, locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <div className="p-4"><Empty icon="megaphone">{T("هیچ اطلاعیهٔی ثبت نشده است.", "No announcements.")}</Empty></div>
            )
          ) : (
            <div className="p-4"><Empty icon="megaphone">{T("هیچ اطلاعیهٔی ثبت نشده است.", "No announcements.")}</Empty></div>
          )}
        </Panel>
      )}
    </div>
  );
}
