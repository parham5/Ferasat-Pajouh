"use client";

import { useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiPost, useApi } from "@/lib/client/api";
import { Empty, StatusBadge } from "@/components/ui/kit";
import { FlashBar, Panel, Query, TableWrap, dateText, useAct, type Rec } from "../ui";

export function TeacherReviews({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("teacher/reviews");
  const respondAct = useAct();
  const [respondId, setRespondId] = useState<string | null>(null);
  const [response, setResponse] = useState("");

  const submitResponse = async (e: FormEvent) => {
    e.preventDefault();
    if (!respondId) return;
    const ok = await respondAct.run(() => apiPost(`teacher/reviews/${respondId}/respond`, { response }), T("پاسخ شما ثبت شد و دانش‌آموز مطلع گردید.", "Your response was recorded and the student notified."));
    if (ok) { setRespondId(null); setResponse(""); q.reload(); }
  };

  const cancelRespond = () => { setRespondId(null); setResponse(""); };

  return (
    <Query q={q} locale={locale}>
      {(d) => {
        const reviews = d.reviews ?? [];
        const openReviews = reviews.filter((r: Rec) => r.status === "PENDING" || r.status === "TEACHER_RESPONDED");
        return (
          <div>
            <FlashBar act={respondAct} locale={locale} />
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="card p-4">
                <p className="text-xs muted">{T("درخواست‌های بازبر،ی", "Review requests")}</p>
                <p className="display mt-1 text-2xl">{openReviews.length}</p>
              </div>
              <div className="card p-4">
                <p className="text-xs muted">{T("پاسخ‌داده‌شده", "Responded")}</p>
                <p className="display mt-1 text-2xl">{reviews.filter((r: Rec) => r.status === "TEACHER_RESPONDED").length}</p>
              </div>
            </div>

            {openReviews.length > 0 ? (
              <Panel title={T("درخواست‌های در انتظار پاسخ", "Pending review requests")} pad={false}>
                <TableWrap>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{T("دانش‌آموز", "Student")}</th>
                        <th>{T("مورد بازبینی", "Review target")}</th>
                        <th>{T("دلیل", "Reason")}</th>
                        <th>{T("تاریخ", "Date")}</th>
                        <th className="text-right"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {openReviews.map((r: Rec) => (
                        <tr key={r.id}>
                          <td>{r.student?.firstName} {r.student?.lastName}</td>
                          <td>{r.reportCard?.termLabelFa ?? r.attempt?.exam?.title ?? "—"}</td>
                          <td className="max-w-xs whitespace-pre-line">{r.reason}</td>
                          <td>{dateText(r.createdAt, locale)}</td>
                          <td className="text-right">
                            {respondId === r.id ? (
                              <div className="flex gap-2">
                                <button type="button" className="btn btn-sm btn-outline" onClick={cancelRespond}>{T("انصراف", "Cancel")}</button>
                              </div>
                            ) : (
                              <button type="button" className="btn btn-sm btn-outline" onClick={() => { setRespondId(r.id); setResponse(r.teacherResponse || ""); }}>{T("پاسخ", "Respond")}</button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {respondId && openReviews.find((r: Rec) => r.id === respondId) && (
                        <tr>
                          <td colSpan={5} className="p-4">
                            <form onSubmit={submitResponse} className="space-y-3">
                              <label htmlFor="review-response" className="label">{T("پاسخ مدرس (حداقل ۳ نویسه)", "Teacher response (min 3 chars)")}</label>
                              <textarea id="review-response" minLength={3} className="textarea" rows={3} required maxLength={2000} value={response} onChange={(e) => setResponse(e.target.value)} />
                              <div className="flex gap-2">
                                <button type="submit" className="btn btn-sm" disabled={respondAct.busy}>{respondAct.busy ? T("در حال ارسال…", "Sending…") : T("ارسال پاسخ", "Send response")}</button>
                                <button type="button" className="btn btn-sm btn-outline" onClick={cancelRespond}>{T("انصراف", "Cancel")}</button>
                              </div>
                            </form>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </TableWrap>
              </Panel>
            ) : (
              <div className="p-6"><Empty icon="flag">{T("هیچ درخواست بازبینی نمره‌ای در انتظار پاسخ نیست.", "No grade review requests awaiting response.")}</Empty></div>
            )}

            <Panel title={T("همهٔ درخواست‌ها", "All review requests")} pad={false}>
              {reviews.length ? (
                <TableWrap>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{T("دانش‌آموز", "Student")}</th>
                        <th>{T("مورد بازبینی", "Review target")}</th>
                        <th>{T("وضعیت", "Status")}</th>
                        <th>{T("تاریخ", "Date")}</th>
                        <th>{T("پاسخ مدرس", "Teacher response")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reviews.map((r: Rec) => (
                        <tr key={r.id}>
                          <td>{r.student?.firstName} {r.student?.lastName}</td>
                          <td>{r.reportCard?.termLabelFa ?? r.attempt?.exam?.title ?? "—"}</td>
                          <td><StatusBadge status={r.status} locale={locale} /></td>
                          <td>{dateText(r.createdAt, locale)}</td>
                          <td>{r.teacherResponse ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              ) : (
                <div className="p-4"><Empty icon="flag">{T("هیچ درخواست بازبینی نمره‌ای وجود ندارد.", "No grade review requests.")}</Empty></div>
              )}
            </Panel>
          </div>
        );
      }}
    </Query>
  );
}
