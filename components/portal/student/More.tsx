"use client";

import { useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiPost, useApi } from "@/lib/client/api";
import { Empty, Icon, Notice, StatusBadge } from "@/components/ui/kit";
import { href, portalHref } from "@/components/site/paths";
import { FlashBar, Panel, Pill, Query, TableWrap, dateText, moneyText, numText, useAct, type Rec } from "../ui";

/* ============================== Report cards ============================== */

const SKILL_LABELS: Record<string, [string, string]> = {
  reading: ["خواندن", "Reading"],
  writing: ["نوشتن", "Writing"],
  speaking: ["گفتار", "Speaking"],
  listening: ["شنیدن", "Listening"],
  grammar: ["دستور زبان", "Grammar"],
};

export function StudentReports({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/report-cards");
  return (
    <Query q={q} locale={locale}>
      {(d) =>
        d.reportCards?.length ? (
          <div className="space-y-5">
            {d.reportCards.map((r: Rec) => (
              <article key={r.id} className="card p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="eyebrow">{r.class?.course ? `${r.class.course.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی استانبولی", "Turkish")} · ${r.class.course.levelCode}` : ""}</p>
                    <h3 className="text-lg font-bold">{locale === "fa" ? r.termLabelFa : r.termLabelEn}</h3>
                    <p className="text-xs muted">{locale === "fa" ? r.class?.course?.titleFa : r.class?.course?.titleEn} · {r.class?.code} · {T("انتشار: ", "Published: ")}{dateText(r.publishedAt, locale)}</p>
                  </div>
                  <div className="text-end">
                    <p className="text-xs muted">{T("نمرهٔ کلی", "Overall")}</p>
                    <p className="display text-4xl">{numText(r.overall, locale)}<span className="text-base muted"> / 100</span></p>
                  </div>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
                  {(["reading", "writing", "speaking", "listening", "grammar"] as const).map((k) => (
                    <div key={k} className="card-quiet p-3">
                      <p className="text-xs muted">{T(SKILL_LABELS[k][0], SKILL_LABELS[k][1])}</p>
                      <p className="mt-1 text-xl font-bold">{r[k] === null || r[k] === undefined ? "—" : numText(r[k], locale)}</p>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--panel-2)" }} aria-hidden="true">
                        <div className="h-full rounded-full bg-[var(--color-turquoise)]" style={{ width: `${Math.max(0, Math.min(100, Number(r[k] ?? 0)))}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                {r.teacherComment && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold muted">{T("نظر مدرس", "Teacher's comment")}</p>
                    <p className="mt-1 whitespace-pre-line text-sm leading-7">{r.teacherComment}</p>
                  </div>
                )}
                {r.weaknesses && (
                  <div className="mt-3">
                    <p className="text-xs font-semibold muted">{T("نقاط قابل بهبود", "Areas to improve")}</p>
                    <p className="mt-1 whitespace-pre-line text-sm leading-7">{r.weaknesses}</p>
                  </div>
                )}

                {r.reviews?.length > 0 && (
                  <div className="mt-4 border-t pt-3" style={{ borderColor: "var(--line)" }}>
                    <p className="mb-2 text-xs font-semibold muted">{T("درخواست‌های بازبینی من", "My review requests")}</p>
                    <ul className="space-y-2">
                      {r.reviews.map((rv: Rec) => (
                        <li key={rv.id} className="card-quiet p-3 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <StatusBadge status={rv.status} locale={locale} />
                            <span className="text-xs muted">{dateText(rv.createdAt, locale)}</span>
                          </div>
                          <p className="mt-1.5 whitespace-pre-line"><b>{T("دلیل من: ", "My reason: ")}</b>{rv.reason}</p>
                          {rv.response && (
                            <p className="mt-2 whitespace-pre-line rounded bg-[var(--panel-2)] p-2.5"><b>{T("پاسخ مدرس: ", "Teacher's response: ")}</b>{rv.response}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <ReportReviewForm locale={locale} reportId={r.id} hasOpen={r.reviews?.some((rv: Rec) => rv.status === "PENDING" || rv.status === "TEACHER_RESPONDED")} onDone={q.reload} />
              </article>
            ))}
          </div>
        ) : (
          <Empty icon="chart">{T("هنوز کارنامهٔ منتشرشده‌ای ندارید. کارنامه‌ها پس از نمره‌دهی و انتشار توسط آموزشگاه اینجا نمایش داده می‌شوند.", "You have no published report cards yet. Report cards appear here once graded and published by the academy.")}</Empty>
        )
      }
    </Query>
  );
}

function ReportReviewForm({ locale, reportId, hasOpen, onDone }: { locale: Locale; reportId: string; hasOpen: boolean; onDone: () => void }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const act = useAct();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (hasOpen) {
    return <p className="mt-3 text-xs" style={{ color: "var(--warn)" }}>{T("درخواست بازبینی شما برای این کارنامه در حال بررسی است.", "Your review request for this report card is being reviewed.")}</p>;
  }
  if (!open) {
    return (
      <button type="button" className="btn btn-sm btn-outline mt-4" onClick={() => setOpen(true)}>
        <Icon name="flag" className="size-4" />
        {T("درخواست بازبینی کارنامه", "Request a review")}
      </button>
    );
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await act.run(() => apiPost(`student/report-cards/${reportId}/review`, { reason }), T("درخواست بازبینی شما ثبت شد و برای مدرس ارسال گردید.", "Your review request was submitted to the teacher."));
    if (ok) {
      setReason("");
      setOpen(false);
      onDone();
    }
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border-t pt-4" style={{ borderColor: "var(--line)" }}>
      <FlashBar act={act} locale={locale} />
      <div>
        <label className="label" htmlFor={`rr-${reportId}`}>{T("دلیل درخواست بازبینی (حداقل ۱۰ نویسه)", "Reason for review (at least 10 characters)")}</label>
        <textarea id={`rr-${reportId}`} className="textarea" required minLength={10} maxLength={1500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      <div className="flex gap-2">
        <button type="submit" className="btn btn-sm" disabled={act.busy}>{T("ارسال درخواست", "Send request")}</button>
        <button type="button" className="btn btn-sm btn-outline" onClick={() => setOpen(false)}>{T("انصراف", "Cancel")}</button>
      </div>
    </form>
  );
}

/* ============================== Learning roadmap ============================== */

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
const LEVEL_TITLES: Record<string, [string, string]> = {
  A1: ["آغاز راه", "First steps"],
  A2: ["زندگی روزمره", "Everyday life"],
  B1: ["مکالمهٔ مستقل", "Independent conversation"],
  B2: ["بیان روان", "Fluent expression"],
  C1: ["تسلط پیشرفته", "Advanced mastery"],
  C2: ["تسلط کامل", "Full mastery"],
};

export function StudentRoadmap({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/roadmap");
  return (
    <Query q={q} locale={locale}>
      {(d) => {
        const input = d.input ?? {};
        const progress = d.progress ?? {};
        const skills = input.skills as Record<string, number> | null;
        return (
          <div>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <Panel title={T("مسیر شش‌سطحی شما", "Your six-level path")} lead={T("این مسیر بر پایهٔ کلاس‌ها، کارنامه‌ها، آزمون‌ها و گواهی‌های واقعی شما ساخته می‌شود.", "This path is built from your actual classes, report cards, exams and certificates.")}>
                <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {(d.skillTree ?? []).map((node: Rec) => {
                    const tone = node.status === "COMPLETED" ? "border-[var(--color-turquoise)]" : node.status === "CURRENT" ? "border-[var(--color-orange)]" : "opacity-75";
                    return (
                      <li key={node.level} className={`card-quiet border-2 p-4 ${tone}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="display text-2xl" dir="ltr">{node.level}</span>
                          {node.status === "COMPLETED" ? <Pill tone="ok">{T("تکمیل‌شده", "Completed")}</Pill> : node.status === "CURRENT" ? <Pill tone="orange">{T("سطح فعلی", "Current")}</Pill> : <Pill>{T("قفل", "Locked")}</Pill>}
                        </div>
                        <p className="mt-1 font-semibold">{T(LEVEL_TITLES[node.level]?.[0] ?? node.level, LEVEL_TITLES[node.level]?.[1] ?? node.level)}</p>
                        <p className="mt-1 text-xs muted">
                          {node.status === "COMPLETED" ? T("این سطح را گذرانده‌اید.", "You have completed this level.") : node.status === "CURRENT" ? T("در حال یادگیری این سطح هستید.", "You are learning at this level.") : node.prerequisiteMet ? T("پس از تکمیل سطح فعلی باز می‌شود.", "Unlocks after the current level.") : T("ابتدا سطح پیش‌نیاز را کامل کنید.", "Complete the prerequisite level first.")}
                        </p>
                        {node.status !== "LOCKED" && (
                          <a className="link mt-2 inline-flex items-center gap-1 text-sm" href={href(locale, node.coursesHref)}>
                            {T("دوره‌های این سطح", "Courses at this level")}
                            <Icon name="arrow" className="size-4 rtl:rotate-180" />
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ol>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="text-sm muted">{T("شاخص سطح:", "CEFR index:")}</span>
                  <div className="flex gap-1" aria-hidden="true">
                    {LEVELS.map((lv, i) => (
                      <span key={lv} className={`grid h-8 w-9 place-items-center rounded text-xs font-bold ${i < (progress.cefrIndex ?? 0) ? "bg-[var(--color-orange)] text-[var(--color-charcoal)]" : "card-quiet"}`}>{lv}</span>
                    ))}
                  </div>
                  <span className="text-sm muted">{numText(progress.cefrIndex, locale)} / {numText(progress.total ?? 6, locale)}</span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <a className="btn btn-sm" href={href(locale, "/virtual-academy")}><Icon name="spark" className="size-4" />{T("دیدن این مسیر در آکادمی مجازی", "View this path in the virtual academy")}</a>
                </div>
              </Panel>

              <div>
                <Panel title={T("پروندهٔ یادگیری", "Learning profile")}>
                  <dl className="space-y-2 text-sm">
                    <div className="flex justify-between gap-2"><dt className="muted">{T("زبان فعلی", "Current language")}</dt><dd className="font-semibold">{input.languageCode ? (input.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی استانبولی", "Turkish")) : "—"}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="muted">{T("سطح فعلی", "Current level")}</dt><dd className="font-semibold" dir="ltr">{input.currentLevel ?? "—"}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="muted">{T("سطوح تکمیل‌شده", "Completed levels")}</dt><dd className="font-semibold" dir="ltr">{input.completedLevels?.length ? input.completedLevels.join(", ") : "—"}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="muted">{T("میانگین آزمون‌ها", "Exam average")}</dt><dd className="font-semibold">{input.examAverage !== null && input.examAverage !== undefined ? `${numText(Math.round(input.examAverage), locale)}٪` : "—"}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="muted">{T("تکالیف باز", "Open assignments")}</dt><dd className="font-semibold">{numText(input.pendingAssignments ?? 0, locale)}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="muted">{T("نمرهٔ قبولی", "Pass mark")}</dt><dd className="font-semibold">{numText(input.passScore, locale)}٪</dd></div>
                  </dl>
                  <div className="mt-4">
                    <p className="mb-2 text-xs font-semibold muted">{T("مهارت‌ها", "Skills")}</p>
                    {skills ? (
                      <div className="space-y-2">
                        {(["reading", "writing", "speaking", "listening"] as const).map((k) => (
                          <div key={k}>
                            <div className="flex justify-between text-xs"><span>{T(SKILL_LABELS[k][0], SKILL_LABELS[k][1])}</span><span>{numText(skills[k], locale)} / 100</span></div>
                            <div className="mt-1 h-2 overflow-hidden rounded-full" style={{ background: "var(--panel-2)" }}>
                              <div className="h-full rounded-full bg-[var(--color-turquoise)]" style={{ width: `${Math.max(0, Math.min(100, skills[k] ?? 0))}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs muted">{T("پس از انتشار نخستین کارنامه، سطح مهارت‌ها اینجا نمایش داده می‌شود.", "Skill levels appear here after your first report card is published.")}</p>
                    )}
                  </div>
                </Panel>

                {d.placementResults?.length > 0 && (
                  <Panel title={T("نتایج تعیین سطح", "Placement results")}>
                    <ul className="space-y-2 text-sm">
                      {d.placementResults.map((p: Rec) => (
                        <li key={p.id} className="card-quiet flex items-center justify-between gap-2 p-3">
                          <span>
                            <span className="block font-semibold">{p.suggestedLevel ?? "—"} · {p.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی استانبولی", "Turkish")}</span>
                            <span className="text-xs muted">{dateText(p.createdAt, locale)}</span>
                          </span>
                          <StatusBadge status={p.status} locale={locale} />
                        </li>
                      ))}
                    </ul>
                  </Panel>
                )}
              </div>
            </div>

            <Panel title={T("پیشنهادهای گام بعدی", "Recommended next steps")} lead={T("هر پیشنهاد بر اساس قاعده‌ای روشن از داده‌های واقعی شما ساخته شده است.", "Each suggestion follows a clear rule from your real data.")}>
              {d.recommendations?.length ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {d.recommendations.map((r: Rec) => (
                    <article key={r.id} className="card-quiet p-4">
                      <div className="flex items-center justify-between gap-2">
                        <Pill tone={r.priority === "HIGH" ? "orange" : "default"}>{r.priority === "HIGH" ? T("مهم", "High") : r.priority === "MEDIUM" ? T("متوسط", "Medium") : T("کم", "Low")}</Pill>
                        <span className="text-[0.7rem] muted">{r.type}</span>
                      </div>
                      <h3 className="mt-2 font-bold">{locale === "fa" ? r.titleFa : r.titleEn}</h3>
                      <p className="mt-1 text-sm muted">{locale === "fa" ? r.reasonFa : r.reasonEn}</p>
                      <a href={href(locale, r.href)} className="btn btn-sm mt-3">
                        {T("انجام این گام", "Take this step")}
                        <Icon name="arrow" className="size-4 rtl:rotate-180" />
                      </a>
                    </article>
                  ))}
                </div>
              ) : (
                <Empty icon="roadmap">{T("در حال حاضر پیشنهاد تازه‌ای وجود ندارد.", "There are no new recommendations right now.")}</Empty>
              )}
            </Panel>

            {d.latestReport && (
              <Panel title={T("آخرین کارنامه", "Latest report card")} actions={<a className="link text-sm" href={portalHref(locale, "STUDENT", "reports")}>{T("همهٔ کارنامه‌ها", "All report cards")}</a>}>
                <p className="text-sm"><b>{locale === "fa" ? d.latestReport.termLabelFa : d.latestReport.termLabelEn}</b> · {T("نمرهٔ کلی: ", "Overall: ")}{numText(d.latestReport.overall, locale)} / 100</p>
              </Panel>
            )}
          </div>
        );
      }}
    </Query>
  );
}

/* ============================== Finance ============================== */

export function StudentFinance({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/finance");
  return (
    <Query q={q} locale={locale}>
      {(d) => (
        <div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card p-4"><p className="text-xs muted">{T("جمع صورتحساب‌ها", "Total billed")}</p><p className="display mt-1 text-2xl">{moneyText(d.totals?.billed, locale)}</p></div>
            <div className="card p-4"><p className="text-xs muted">{T("پرداخت‌شده", "Paid")}</p><p className="display mt-1 text-2xl" style={{ color: "var(--ok)" }}>{moneyText(d.totals?.paid, locale)}</p></div>
            <div className="card p-4"><p className="text-xs muted">{T("ماندهٔ بدهی", "Outstanding")}</p><p className="display mt-1 text-2xl" style={{ color: d.totals?.outstanding > 0 ? "var(--bad)" : undefined }}>{moneyText(d.totals?.outstanding, locale)}</p></div>
          </div>

          <Notice tone="info">
            {T("پرداخت آنلاین در این سامانه فعال نیست. برای تسویه، به واحد مالی آموزشگاه مراجعه کنید یا با شمارهٔ ۰۹۱۴۴۱۰۲۳۵۴ تماس بگیرید. پرداخت‌های ثبت‌شده توسط واحد مالی در این صفحه نمایش داده می‌شود.", "Online payment is not enabled in this system. To settle, visit the academy finance desk or call 09144102354. Payments recorded by the finance desk appear here.")}
          </Notice>

          <Panel title={T("صورتحساب‌های من", "My invoices")} pad={false}>
            {d.invoices?.length ? (
              <TableWrap>
                <table className="table">
                  <thead>
                    <tr>
                      <th>{T("شماره و عنوان", "Number & title")}</th>
                      <th>{T("سررسید", "Due")}</th>
                      <th>{T("مبلغ خالص", "Net")}</th>
                      <th>{T("پرداخت‌شده", "Paid")}</th>
                      <th>{T("مانده", "Outstanding")}</th>
                      <th>{T("وضعیت", "Status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.invoices.map((inv: Rec) => (
                      <tr key={inv.id}>
                        <td>
                          <span className="block font-semibold">{inv.title}</span>
                          <span className="text-xs muted" dir="ltr">{inv.number}{inv.term ? ` · ${locale === "fa" ? inv.term.nameFa : inv.term.nameEn}` : ""}</span>
                          {inv.discountCode ? <span className="badge ms-1">{inv.discountCode}</span> : null}
                        </td>
                        <td>{dateText(inv.dueDate, locale)}</td>
                        <td>{moneyText(inv.net, locale)}</td>
                        <td>{moneyText(inv.paid, locale)}</td>
                        <td className="font-semibold">{moneyText(inv.outstanding, locale)}</td>
                        <td><StatusBadge status={inv.status} locale={locale} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <div className="p-4"><Empty icon="wallet">{T("هنوز صورتحسابی برای شما صادر نشده است.", "No invoice has been issued for you yet.")}</Empty></div>
            )}
          </Panel>

          {d.invoices?.some((inv: Rec) => (inv.payments?.length ?? 0) > 0) && (
            <Panel title={T("پرداخت‌های ثبت‌شده", "Recorded payments")} pad={false}>
              <TableWrap>
                <table className="table">
                  <thead><tr><th>{T("صورتحساب", "Invoice")}</th><th>{T("تاریخ", "Date")}</th><th>{T("روش", "Method")}</th><th>{T("مبلغ", "Amount")}</th><th>{T("وضعیت", "Status")}</th></tr></thead>
                  <tbody>
                    {d.invoices.flatMap((inv: Rec) => (inv.payments ?? []).map((p: Rec) => (
                      <tr key={p.id}>
                        <td>{inv.title}</td>
                        <td>{dateText(p.paidAt, locale, true)}</td>
                        <td>{{ CASH: T("نقدی", "Cash"), POS_CARD: T("کارت‌خوان", "POS card"), BANK_TRANSFER: T("کارت به کارت / انتقال بانکی", "Bank transfer") }[p.method as string] ?? p.method}</td>
                        <td>{moneyText(p.amount, locale)}</td>
                        <td><StatusBadge status={p.status} locale={locale} /></td>
                      </tr>
                    )))}
                  </tbody>
                </table>
              </TableWrap>
            </Panel>
          )}

          <Panel title={T("کدهای تخفیف فعال", "Active discount codes")} lead={T("هنگام صدور صورتحساب توسط آموزشگاه می‌توانید کد تخفیف را اعلام کنید.", "You can mention a discount code when the academy issues your invoice.")}>
            {d.discounts?.length ? (
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {d.discounts.map((c: Rec) => (
                  <li key={c.id} className="card-quiet flex items-center justify-between gap-2 p-3 text-sm">
                    <span>
                      <span className="block font-bold" dir="ltr">{c.code}</span>
                      <span className="text-xs muted">{c.description ?? ""} · {c.type === "PERCENT" ? `${numText(c.value, locale)}٪` : moneyText(c.value, locale)}</span>
                      {c.expiresAt && <span className="block text-xs muted">{T("تا ", "Until ")}{dateText(c.expiresAt, locale)}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="wallet">{T("در حال حاضر کد تخفیف فعالی وجود ندارد.", "There is no active discount code right now.")}</Empty>
            )}
          </Panel>
        </div>
      )}
    </Query>
  );
}

/* ============================== Certificates ============================== */

export function StudentCertificates({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/certificates");
  return (
    <Query q={q} locale={locale}>
      {(d) =>
        d.certificates?.length ? (
          <div className="grid gap-5 lg:grid-cols-2">
            {d.certificates.map((c: Rec) => (
              <article key={c.id} className="card overflow-hidden">
                <div className="border-b-4 border-[var(--color-gold)] p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="eyebrow">{T("گواهی پایان دوره", "Course completion certificate")}</p>
                      <h3 className="display mt-1 text-2xl">{locale === "fa" ? c.titleFa : c.titleEn}</h3>
                      <p className="mt-1 text-sm muted">{locale === "fa" ? c.courseTitleFa : c.courseTitleEn}</p>
                    </div>
                    <StatusBadge status={c.status} locale={locale} />
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                    <div><dt className="text-xs muted">{T("شمارهٔ گواهی", "Certificate no.")}</dt><dd className="font-mono" dir="ltr">{c.certificateNumber}</dd></div>
                    <div><dt className="text-xs muted">{T("تاریخ صدور", "Issue date")}</dt><dd>{dateText(c.issueDate, locale)}</dd></div>
                    <div><dt className="text-xs muted">{T("زبان و سطح", "Language & level")}</dt><dd>{c.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی استانبولی", "Turkish")} · {c.levelCode}</dd></div>
                    <div><dt className="text-xs muted">{T("کد راستی‌آزمایی", "Verification code")}</dt><dd className="font-mono" dir="ltr">{c.verificationCode}</dd></div>
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <a className="btn btn-sm btn-outline" href={`${href(locale, "/verify")}?code=${encodeURIComponent(c.verificationCode)}`}>
                      <Icon name="shield" className="size-4" />
                      {T("صفحهٔ راستی‌آزمایی", "Verification page")}
                    </a>
                    <button type="button" className="btn btn-sm btn-outline" onClick={() => window.print()}>
                      {T("چاپ / ذخیرهٔ PDF", "Print / save PDF")}
                    </button>
                  </div>
                </div>
                <div className="p-4 text-xs muted">
                  {c.status === "VALID" ? T("این گواهی معتبر است و از طریق صفحهٔ راستی‌آزمایی آموزشگاه قابل بررسی است.", "This certificate is valid and can be checked on the academy verification page.") : T("این نسخه از گواهی دیگر معتبر نیست. برای اطلاعات بیشتر با آموزشگاه تماس بگیرید.", "This version of the certificate is no longer valid. Contact the academy for details.")}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Empty icon="certificate">{T("هنوز گواهی‌ای دریافت نکرده‌اید. گواهی پس از تکمیل دوره و تأیید آموزشگاه صادر می‌شود.", "You have not received a certificate yet. Certificates are issued after course completion and academy approval.")}</Empty>
        )
      }
    </Query>
  );
}
