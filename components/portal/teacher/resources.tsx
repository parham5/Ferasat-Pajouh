"use client";
import {MediaInput} from "../MediaInput";

import { useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiPost, apiDelete, useApi } from "@/lib/client/api";
import { Empty, Icon, } from "@/components/ui/kit";
import { FlashBar, Panel, Query, TableWrap, dateText, useAct, type Rec } from "../ui";

export function TeacherResources({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("teacher/resources");
  const createAct = useAct();
  const deleteAct = useAct();
  const [form, setForm] = useState({ classId: "", titleFa: "", titleEn: "", descriptionFa: "", descriptionEn: "", kind: "DOCUMENT" as "BOOK" | "AUDIO" | "VIDEO" | "DOCUMENT" | "LINK", url: "", fileId: "" });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const payload = { ...form, descriptionFa: form.descriptionFa, descriptionEn: form.descriptionEn, url: form.url, fileId: form.fileId };
    const ok = await createAct.run(() => apiPost("teacher/resources", payload), T("منبع ثبت شد و دانش‌آموزان مطلع شدند.", "Resource created and students notified."));
    if (ok) {
      setForm({ classId: "", titleFa: "", titleEn: "", descriptionFa: "", descriptionEn: "", kind: "DOCUMENT", url: "", fileId: "" });
      q.reload();
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm(T("این منبع حذف شود؟", "Delete this resource?"))) return;
    const ok = await deleteAct.run(() => apiDelete(`teacher/resources/${id}`), T("منبع حذف شد.", "Resource deleted."));
    if (ok) q.reload();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div>
        <FlashBar act={createAct} locale={locale} />
        <FlashBar act={deleteAct} locale={locale} />
        <Panel title={T("منبع کلاس جدید", "Add class resource")} lead={T("منبع آموزشی را برای کلاس‌های خود ثبت کنید. دانش‌آموزان از طریق بخش منابع کلاس به آن دسترسی خواهند داشت.", "Add a learning resource for your classes. Students can access it via the class materials section.")}>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="label" htmlFor="res-class">{T("کلاس", "Class")}</label>
              <select id="res-class" className="select" required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}>
                <option value="">{T("انتخاب کلاس…", "Select class…")}</option>
                {(q.data?.classes ?? []).map((c: Rec) => (
                  <option key={c.id} value={c.id}>{c.code} — {locale === "fa" ? c.course?.titleFa : c.course?.titleEn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="res-title-fa">{T("عنوان (فارسی)", "Title (Persian)")}</label>
              <input id="res-title-fa" className="input" required maxLength={160} value={form.titleFa} onChange={(e) => setForm({ ...form, titleFa: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="res-title-en">{T("عنوان (انگلیسی)", "Title (English)")}</label>
              <input id="res-title-en" className="input" required maxLength={160} value={form.titleEn} onChange={(e) => setForm({ ...form, titleEn: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="res-kind">{T("نوع منبع", "Resource type")}</label>
              <select id="res-kind" className="select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as "BOOK" | "AUDIO" | "VIDEO" | "DOCUMENT" | "LINK" })}>
                <option value="BOOK">{T("کتاب", "Book")}</option>
                <option value="AUDIO">{T("فایل صوتی", "Audio")}</option>
                <option value="VIDEO">{T("ویدیو", "Video")}</option>
                <option value="DOCUMENT">{T("سند", "Document")}</option>
                <option value="LINK">{T("پیوند", "Link")}</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="res-url">{T("پیوند (اختیاری)", "URL (optional)")}</label>
              <input id="res-url" type="url" className="input" dir="ltr" maxLength={500} value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
            </div>
            <div>
              <MediaInput locale={locale} purpose="resource" fileId={form.fileId} onSaved={fileId=>setForm(f=>({...f,fileId}))}/>
            </div>
            <div>
              <label className="label" htmlFor="res-desc-fa">{T("توضیحات (فارسی)", "Description (Persian)")}</label>
              <textarea id="res-desc-fa" className="textarea" rows={2} maxLength={1500} value={form.descriptionFa} onChange={(e) => setForm({ ...form, descriptionFa: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="res-desc-en">{T("توضیحات (انگلیسی)", "Description (English)")}</label>
              <textarea id="res-desc-en" className="textarea" rows={2} maxLength={1500} value={form.descriptionEn} onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })} />
            </div>
            <button type="submit" className="btn w-full" disabled={createAct.busy}>{T("ثبت منبع", "Add resource")}</button>
          </form>
        </Panel>
      </div>

      <div>
        <Query q={q} locale={locale}>
          {(d) => {
            const resources = d.resources ?? [];
            return (
              <Panel title={T("منابع کلاس‌های من", "My class resources")} pad={false}>
                {resources.length ? (
                  <TableWrap>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>{T("عنوان", "Title")}</th>
                          <th>{T("کلاس", "Class")}</th>
                          <th>{T("نوع", "Type")}</th>
                          <th>{T("تاریخ", "Date")}</th>
                          <th className="text-right"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {resources.map((r: Rec) => (
                          <tr key={r.id}>
                            <td>
                              <span className="block font-semibold">{locale === "fa" ? r.titleFa : r.titleEn}</span>
                              <span className="text-xs muted">{r.descriptionFa || r.descriptionEn}</span>
                            </td>
                            <td>{r.class?.code}</td>
                            <td>{r.kind}</td>
                            <td>{dateText(r.createdAt, locale)}</td>
                            <td className="text-right">
                              {r.file?.id && (
                                <a className="btn btn-sm btn-outline" href={`/api/files/${r.file.id}`} target="_blank" rel="noreferrer">
                                  <Icon name="download" className="size-4" />
                                  {r.file.originalName}
                                </a>
                              )}
                              <button type="button" className="btn btn-sm btn-outline" onClick={() => remove(r.id)} disabled={deleteAct.busy}>{T("حذف", "Delete")}</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableWrap>
                ) : (
                  <div className="p-4"><Empty icon="folder">{T("هیچ منبعی ثبت نشده است.", "No resources created.")}</Empty></div>
                )}
              </Panel>
            );
          }}
        </Query>
      </div>
    </div>
  );
}
