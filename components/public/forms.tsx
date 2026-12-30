"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { COPY, copySelection } from "@/content/copy";
import { SITE } from "@/lib/content/site";
import { apiGet, apiPost, fieldErrors, ApiClientError } from "@/lib/client/api";
import { ErrorText, Field, Flash, Icon, L, Notice, useFlash } from "@/components/ui/kit";
import { CONTACT } from "@/content/academy";

const inputCls = "input";

export function PhoneActions({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const [copied, setCopied] = useState(false);
  if (!CONTACT.phone) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT.phone as string);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <a href={`tel:${CONTACT.phone}`} className="btn">
        <Icon name="phone" className="size-4" />
        {t.forms.callNow} <span dir="ltr">{CONTACT.phone}</span>
      </a>
      <a href={`sms:${CONTACT.phone}`} className="btn btn-outline">
        <Icon name="chat" className="size-4" />
        {t.forms.smsNow}
      </a>
      <button type="button" className="btn btn-outline" onClick={copy}>
        <Icon name={copied ? "check" : "copy"} className="size-4" />
        {copied ? t.common.copied : t.forms.copyPhone}
      </button>
    </div>
  );
}

function Success({ children }: { children: React.ReactNode }) {
  return (
    <Notice tone="ok">
      <span className="flex items-start gap-2">
        <Icon name="check" className="mt-0.5 size-4" />
        <span>{children}</span>
      </span>
    </Notice>
  );
}

/* ---------- Contact ---------- */

export function ContactForm({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const flash = useFlash();
  const [fields, setFields] = useState<Record<string, string>>({});
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    flash.clear();
    setFields({});
    try {
      await apiPost("public/contact", {
        fullName: String(fd.get("fullName") ?? ""),
        mobile: String(fd.get("mobile") ?? ""),
        email: String(fd.get("email") ?? ""),
        subject: String(fd.get("subject") ?? ""),
        message: String(fd.get("message") ?? ""),
      });
      form.reset();
      setDone(true);
    } catch (error) {
      setFields(fieldErrors(error));
      flash.setError(error);
    } finally {
      setBusy(false);
    }
  }
  if (done) return <Success>{t.forms.contactSent}</Success>;
  return (
    <form onSubmit={submit} className="space-y-4" noValidate={false}>
      <Flash error={flash.error} onClear={flash.clear} locale={locale} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.forms.fullName} error={fields.fullName}>
          {(id) => <input id={id} name="fullName" className={inputCls} required minLength={2} maxLength={100} autoComplete="name" />}
        </Field>
        <Field label={t.forms.mobile} hint={t.forms.mobileHint} error={fields.mobile}>
          {(id) => <input id={id} name="mobile" className={inputCls} inputMode="tel" dir="ltr" maxLength={20} autoComplete="tel" />}
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.forms.email} error={fields.email}>
          {(id) => <input id={id} name="email" type="email" className={inputCls} dir="ltr" maxLength={120} autoComplete="email" />}
        </Field>
        <Field label={t.forms.subject} error={fields.subject}>
          {(id) => <input id={id} name="subject" className={inputCls} required minLength={2} maxLength={150} />}
        </Field>
      </div>
      <Field label={t.forms.message} error={fields.message}>
        {(id) => <textarea id={id} name="message" className="textarea" required minLength={5} maxLength={3000} />}
      </Field>
      <button type="submit" className="btn" disabled={busy}>
        {busy ? t.common.sending : t.common.submit}
      </button>
    </form>
  );
}

/* ---------- Consultation ---------- */

export function ConsultForm({ locale, defaultLanguage = "" }: { locale: Locale; defaultLanguage?: string }) {
  const t = SITE[locale];
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const flash = useFlash();
  const [fields, setFields] = useState<Record<string, string>>({});
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    flash.clear();
    setFields({});
    try {
      await apiPost("public/consultation", {
        fullName: String(fd.get("fullName") ?? ""),
        mobile: String(fd.get("mobile") ?? ""),
        languageCode: String(fd.get("languageCode") ?? ""),
        ageGroup: String(fd.get("ageGroup") ?? ""),
        message: String(fd.get("message") ?? ""),
      });
      form.reset();
      setDone(true);
    } catch (error) {
      setFields(fieldErrors(error));
      flash.setError(error);
    } finally {
      setBusy(false);
    }
  }
  if (done) return <Success>{t.forms.consultSent}</Success>;
  return (
    <form onSubmit={submit} className="space-y-4">
      <Flash error={flash.error} onClear={flash.clear} locale={locale} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.forms.fullName} error={fields.fullName}>
          {(id) => <input id={id} name="fullName" className={inputCls} required minLength={2} maxLength={100} autoComplete="name" />}
        </Field>
        <Field label={t.forms.mobile} hint={t.forms.mobileHint} error={fields.mobile}>
          {(id) => <input id={id} name="mobile" className={inputCls} required inputMode="tel" dir="ltr" maxLength={20} autoComplete="tel" />}
        </Field>
        <Field label={t.forms.language} error={fields.languageCode}>
          {(id) => (
            <select id={id} name="languageCode" className="select" defaultValue={defaultLanguage}>
              <option value="">{t.forms.any}</option>
              <option value="en">{t.courses.languageNames.en}</option>
              <option value="tr">{t.courses.languageNames.tr}</option>
            </select>
          )}
        </Field>
        <Field label={t.forms.ageGroup} error={fields.ageGroup}>
          {(id) => (
            <select id={id} name="ageGroup" className="select" defaultValue="">
              <option value="">{t.forms.any}</option>
              <option value="CHILDREN">{t.courses.ageNames.CHILDREN}</option>
              <option value="TEENAGERS">{t.courses.ageNames.TEENAGERS}</option>
              <option value="ADULTS">{t.courses.ageNames.ADULTS}</option>
            </select>
          )}
        </Field>
      </div>
      <Field label={t.forms.message} error={fields.message}>
        {(id) => <textarea id={id} name="message" className="textarea" required minLength={5} maxLength={2000} />}
      </Field>
      <button type="submit" className="btn" disabled={busy}>
        {busy ? t.common.sending : t.common.submit}
      </button>
    </form>
  );
}

/* ---------- Placement appointment ---------- */

export function AppointmentForm({ locale, defaultLanguage = "en" }: { locale: Locale; defaultLanguage?: string }) {
  const t = SITE[locale];
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const flash = useFlash();
  const [fields, setFields] = useState<Record<string, string>>({});
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    flash.clear();
    setFields({});
    try {
      await apiPost("public/placement-appointment", {
        fullName: String(fd.get("fullName") ?? ""),
        mobile: String(fd.get("mobile") ?? ""),
        languageCode: String(fd.get("languageCode") ?? "en"),
        ageGroup: String(fd.get("ageGroup") ?? ""),
        preferredDate: String(fd.get("preferredDate") ?? ""),
        note: String(fd.get("note") ?? ""),
      });
      form.reset();
      setDone(true);
    } catch (error) {
      setFields(fieldErrors(error));
      flash.setError(error);
    } finally {
      setBusy(false);
    }
  }
  if (done) return <Success>{t.forms.placementSent}</Success>;
  return (
    <form onSubmit={submit} className="space-y-4">
      <Flash error={flash.error} onClear={flash.clear} locale={locale} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.forms.fullName} error={fields.fullName}>
          {(id) => <input id={id} name="fullName" className={inputCls} required minLength={2} maxLength={100} autoComplete="name" />}
        </Field>
        <Field label={t.forms.mobile} hint={t.forms.mobileHint} error={fields.mobile}>
          {(id) => <input id={id} name="mobile" className={inputCls} required inputMode="tel" dir="ltr" maxLength={20} autoComplete="tel" />}
        </Field>
        <Field label={t.forms.language} error={fields.languageCode}>
          {(id) => (
            <select id={id} name="languageCode" className="select" defaultValue={defaultLanguage} required>
              <option value="en">{t.courses.languageNames.en}</option>
              <option value="tr">{t.courses.languageNames.tr}</option>
            </select>
          )}
        </Field>
        <Field label={t.forms.ageGroup} error={fields.ageGroup}>
          {(id) => (
            <select id={id} name="ageGroup" className="select" defaultValue="">
              <option value="">{t.forms.any}</option>
              <option value="CHILDREN">{t.courses.ageNames.CHILDREN}</option>
              <option value="TEENAGERS">{t.courses.ageNames.TEENAGERS}</option>
              <option value="ADULTS">{t.courses.ageNames.ADULTS}</option>
            </select>
          )}
        </Field>
      </div>
      <Field label={t.forms.preferredDate} error={fields.preferredDate}>
        {(id) => <input id={id} name="preferredDate" type="date" className={inputCls} dir="ltr" />}
      </Field>
      <Field label={t.forms.note} error={fields.note}>
        {(id) => <textarea id={id} name="note" className="textarea" maxLength={1000} />}
      </Field>
      <button type="submit" className="btn" disabled={busy}>
        {busy ? t.common.sending : t.common.submit}
      </button>
    </form>
  );
}

/* ---------- Online self-placement test ---------- */

const SELF_STATEMENTS: { level: "A1" | "A2" | "B1" | "B2" | "C1" | "C2"; fa: string; en: string }[] = [
  { level: "A1", fa: "می‌توانم خودم را معرفی کنم و پرسش‌های بسیار ساده بپرسم.", en: "I can introduce myself and ask very simple questions." },
  { level: "A2", fa: "از عهدهٔ موقعیت‌های روزمره مثل خرید، سفر و صحبت دربارهٔ خانواده برمی‌آیم.", en: "I can handle everyday situations such as shopping, travel and talking about my family." },
  { level: "B1", fa: "می‌توانم دربارهٔ تجربه‌ها، رؤیاها و نظرهایم توضیح بدهم.", en: "I can explain my experiences, dreams and opinions." },
  { level: "B2", fa: "می‌توانم دربارهٔ موضوع‌های گوناگون با روانی نسبی گفت‌وگو کنم و متن تخصصی بفهمم.", en: "I can converse fairly fluently on many topics and understand specialist texts." },
  { level: "C1", fa: "می‌توانم از زبان به‌صورت انعطاف‌پذیر و مؤثر در کار و تحصیل استفاده کنم.", en: "I can use the language flexibly and effectively for work and study." },
  { level: "C2", fa: "می‌توانم متون پیچیده را بفهمم و با دقت و ظرافت بیان کنم.", en: "I can understand complex texts and express myself with precision and nuance." },
];

export function SelfPlacement({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const [languageCode, setLanguageCode] = useState<"en" | "tr" | "fa">("en");
  const [answers, setAnswers] = useState<Record<string, boolean>>({ A1: false, A2: false, B1: false, B2: false, C1: false, C2: false });
  const [leadName, setLeadName] = useState("");
  const [leadMobile, setLeadMobile] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ level: string; stored: boolean } | null>(null);
  const flash = useFlash();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    flash.clear();
    try {
      const res = await apiPost<{ level: string; score: number; stored: boolean }>("public/placement-self", { languageCode, answers, leadName, leadMobile });
      setResult({ level: res.level, stored: res.stored });
    } catch (error) {
      flash.setError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-5 p-5">
      <Flash error={flash.error} ok={null} onClear={flash.clear} locale={locale} />
      <Field label={t.forms.language}>
        {(id) => (
          <select id={id} className="select" value={languageCode} onChange={(e) => setLanguageCode(e.target.value as typeof languageCode)}>
            <option value="en">{t.courses.languageNames.en}</option>
            <option value="tr">{t.courses.languageNames.tr}</option>
            <option value="fa">{L(locale, "فارسی", "Persian")}</option>
          </select>
        )}
      </Field>
      <ol className="space-y-3">
        {SELF_STATEMENTS.map((s) => (
          <li key={s.level} className="card-quiet flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="badge badge-orange mt-0.5 shrink-0" dir="ltr">
                {s.level}
              </span>
              <span className="text-sm leading-7">{L(locale, s.fa, s.en)}</span>
            </div>
            <fieldset className="m-0 flex min-w-0 shrink-0 gap-1 border-0 p-0" aria-label={`${s.level}`}>
              <button
                type="button"
                className={`btn btn-sm ${answers[s.level] ? "" : "btn-outline"}`}
                aria-pressed={answers[s.level] === true}
                onClick={() => setAnswers((a) => ({ ...a, [s.level]: true }))}
              >
                {L(locale, "بله، می‌توانم", "Yes, I can")}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${answers[s.level] === false ? "btn-dark" : "btn-outline"}`}
                aria-pressed={answers[s.level] === false}
                onClick={() => setAnswers((a) => ({ ...a, [s.level]: false }))}
              >
                {L(locale, "هنوز نه", "Not yet")}
              </button>
            </fieldset>
          </li>
        ))}
      </ol>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={L(locale, "نام شما (اختیاری، برای ثبت نتیجه)", "Your name (optional, to save the result)")}>
          {(id) => <input id={id} className="input" value={leadName} onChange={(e) => setLeadName(e.target.value)} maxLength={100} autoComplete="name" />}
        </Field>
        <Field label={L(locale, "شمارهٔ همراه (اختیاری)", "Mobile number (optional)")}>
          {(id) => <input id={id} className="input" value={leadMobile} onChange={(e) => setLeadMobile(e.target.value)} maxLength={20} dir="ltr" inputMode="tel" autoComplete="tel" />}
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn" disabled={busy}>
          {busy ? t.common.sending : L(locale, "دیدن سطح پیشنهادی", "See my suggested level")}
        </button>
        <span className="text-xs muted">{t.placement.note}</span>
      </div>
      {result && (
        <Notice tone="ok">
          <p className="font-semibold">
            {t.placement.suggested}: <span dir="ltr">{result.level}</span>
          </p>
          <p className="mt-1 text-sm">
            {result.stored ? L(locale, "نتیجه برای پیگیری آموزشگاه ثبت شد.", "The result was saved for the academy to follow up.") : t.placement.note}{" "}
            <a className="link" href={`${locale === "en" ? "/en" : ""}/placement#appointment`}>
              {t.forms.placementTitle}
            </a>
          </p>
        </Notice>
      )}
    </form>
  );
}

/* ---------- Certificate verification ---------- */

type CertificateResult = {
  certificateNumber: string;
  verificationCode: string;
  titleFa: string;
  titleEn: string;
  languageCode: string;
  levelCode: string;
  courseTitleFa: string;
  courseTitleEn: string;
  issueDate: string;
  status: string;
  version: number;
  holder: string;
};

export function VerifyForm({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [cert, setCert] = useState<CertificateResult | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initial = params.get("code");
    if (initial) setCode(initial);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotFound(false);
    setCert(null);
    try {
      const res = await apiGet<{ certificate: CertificateResult }>(`public/certificates/${encodeURIComponent(code.trim())}`);
      setCert(res.certificate);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) setNotFound(true);
      else setError(err);
    } finally {
      setBusy(false);
    }
  }

  const langName = cert ? (cert.languageCode === "en" ? t.courses.languageNames.en : t.courses.languageNames.tr) : "";
  return (
    <div className="space-y-5">
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="grow">
          <Field label={t.verify.code}>
            {(id) => <input id={id} className="input font-mono uppercase" dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder="FP-VERIFY-…" required minLength={4} maxLength={80} />}
          </Field>
        </div>
        <button type="submit" className="btn" disabled={busy || code.trim().length < 4}>
          {busy ? t.common.loading : t.verify.check}
        </button>
      </form>
      {notFound && <Notice tone="warn">{t.verify.notFound}</Notice>}
      {error !== null && (
        <Notice tone="bad">
          <ErrorText error={error} locale={locale} />
        </Notice>
      )}
      {cert && (
        <article className="card rise overflow-hidden">
          <div className={`px-5 py-4 ${cert.status === "VALID" ? "bg-turquoise text-ivory" : "bg-brick text-ivory"}`}>
            <p className="flex items-center gap-2 font-bold">
              <Icon name={cert.status === "VALID" ? "shield" : "x"} />
              {cert.status === "VALID" ? t.verify.valid : t.verify.revoked}
            </p>
          </div>
          <dl className="grid gap-x-6 gap-y-3 p-5 text-sm sm:grid-cols-2">
            <Row label={t.verify.holder} value={cert.holder} />
            <Row label={t.verify.number} value={cert.certificateNumber} mono />
            <Row label={t.verify.course} value={L(locale, cert.courseTitleFa, cert.courseTitleEn)} />
            <Row label={t.verify.language} value={langName} />
            <Row label={t.verify.level} value={cert.levelCode} />
            <Row label={t.verify.issued} value={new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-ca-persian" : "en-GB", { dateStyle: "long", timeZone: "Asia/Tehran" }).format(new Date(cert.issueDate))} />
            <Row label={t.verify.version} value={String(cert.version)} />
            <Row label={t.verify.status} value={cert.status} />
          </dl>
        </article>
      )}
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs muted">{label}</dt>
      <dd className={mono ? "font-mono text-sm" : ""} dir={mono ? "ltr" : undefined}>
        {value}
      </dd>
    </div>
  );
}

/** Direct phone / SMS / copy controls reused in the finder and course pages. */
export function FinderActions({ locale, summary }: { locale: Locale; summary: string }) {
  const t = SITE[locale];
  const [copied, setCopied] = useState(false);
  const phone = CONTACT.phone;
  const [failed, setFailed] = useState(false);
  const copySummary = async () => {
    setFailed(false);
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      setFailed(true);
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      {phone && (
        <>
          <a className="btn" href={`tel:${phone}`}>
            <Icon name="phone" className="size-4" />
            {t.forms.callNow}
          </a>
          <a className="btn btn-outline" href={`sms:${phone}?body=${encodeURIComponent(summary)}`}>
            <Icon name="chat" className="size-4" />
            {t.forms.smsNow}
          </a>
        </>
      )}
      <button type="button" className="btn btn-outline" onClick={copySummary}>
        <Icon name={copied ? "check" : "copy"} className="size-4" />
        {copied ? t.common.copied : copySelection[locale]}
      </button>
      {failed && <p role="alert" className="basis-full text-sm">{COPY[locale].desk.copyFailed} <bdi>{summary}</bdi></p>}
    </div>
  );
}
