"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { SITE } from "@/lib/content/site";
import { apiPost, fieldErrors } from "@/lib/client/api";
import { Field, Flash, Icon, Notice, useFlash } from "@/components/ui/kit";

function useRequestReturn() {
  const [suffix,setSuffix]=useState("");
  useEffect(()=>{
    const next=new URLSearchParams(location.search).get("next");
    if(next==="/student/requests" || next==="/en/student/requests")setSuffix("?next="+encodeURIComponent(next));
  },[]);
  return suffix;
}

function portalTarget(locale: Locale, home: string) {
  const prefix = locale === "en" ? "/en" : "";
  const next = new URLSearchParams(location.search).get("next")?.replace(/^\/(en|fa)(?=\/)/, "");
  if (next && (next === home || next.startsWith(home + "/")) && !next.includes("\\")) {
    const target = new URL(next, location.origin);
    if (target.pathname.startsWith(home + "/")) return prefix + target.pathname + target.search;
  }
  return prefix + home;
}

function PortalRedirect({ to, locale }: { to: string | null; locale: Locale }) {
  const [seconds, setSeconds] = useState(1);
  useEffect(() => {
    if (!to) return;
    const target = to;
    const timer = setTimeout(() => window.location.assign(target), 900);
    const tick = setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => {
      clearTimeout(timer);
      clearInterval(tick);
    };
  }, [to]);
  if (!to) return null;
  return (
    <Notice tone="ok">
      <span className="flex items-center gap-2">
        <Icon name="check" className="size-4" />
        {locale === "fa" ? "ورود موفق بود. در حال رفتن به پنل…" : "Signed in. Opening your portal…"}
        <a className="link" href={to}>
          {locale === "fa" ? "رفتن به پنل" : "Open portal"}
        </a>
        <span className="sr-only">{seconds}</span>
      </span>
    </Notice>
  );
}

export function LoginForm({ locale }: { locale: Locale }) {
  const suffix=useRequestReturn();
  const t = SITE[locale];

  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const flash = useFlash();
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    setBusy(true);
    flash.clear();
    setFields({});
    try {
      const res = await apiPost<{ redirectTo: string }>("auth/login", { identifier: String(fd.get("identifier") ?? ""), password: String(fd.get("password") ?? "") });
      setTarget(portalTarget(locale, res.redirectTo));
      window.dispatchEvent(new Event("ferasat:session"));
    } catch (error) {
      setFields(fieldErrors(error));
      flash.setError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Flash error={flash.error} ok={null} onClear={flash.clear} locale={locale} />
      <PortalRedirect to={target} locale={locale} />
      <Field label={t.auth.identifier} error={fields.identifier}>
        {(id) => <input id={id} name="identifier" className="input" required dir="ltr" autoComplete="username" inputMode="numeric" maxLength={40} />}
      </Field>
      <Field label={t.auth.password} error={fields.password}>
        {(id) => (
          <div dir="ltr" className="input flex gap-2 p-0! focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-orange">
            <input id={id} name="password" type={show ? "text" : "password"} className="min-w-0 flex-1 bg-transparent ps-3 outline-none!" required autoComplete="current-password" maxLength={200} dir="ltr" />
            <button type="button" dir={locale === "fa" ? "rtl" : "ltr"} className="inline-flex shrink-0 items-center gap-1 px-2 text-xs font-semibold muted hover:text-orange" onClick={() => setShow((v) => !v)} aria-pressed={show}>
              <Icon name="eye" className="size-4" />
              {show ? t.auth.hidePassword : t.auth.showPassword}
            </button>
          </div>
        )}
      </Field>
      <button type="submit" className="btn w-full" disabled={busy || target !== null}>
        {busy ? t.auth.loggingIn : t.auth.login}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <a className="link" href={`${locale === "en" ? "/en" : ""}/forgot-password`}>
          {t.auth.forgot}
        </a>
        <span className="muted">
          {t.auth.noAccount}{" "}
          <a className="link" href={`${locale === "en" ? "/en" : ""}/register${suffix}`}>
            {t.auth.registerLink}
          </a>
        </span>
      </div>
    </form>
  );
}

export function RegisterForm({ locale }: { locale: Locale }) {
  const suffix=useRequestReturn();
  const t = SITE[locale];
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const flash = useFlash();
  const [fields, setFields] = useState<Record<string, string>>({});
  const prefix = locale === "en" ? "/en" : "";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const password = String(fd.get("password") ?? "");
    const confirm = String(fd.get("confirmPassword") ?? "");
    setLocalError(null);
    if (password !== confirm) {
      setLocalError(t.auth.passwordMismatch);
      return;
    }
    if (fd.get("acceptTerms") !== "on") {
      setLocalError(t.auth.termsRequired);
      return;
    }
    setBusy(true);
    flash.clear();
    setFields({});
    try {
      const res = await apiPost<{ redirectTo: string }>("auth/register", {
        firstName: String(fd.get("firstName") ?? ""),
        lastName: String(fd.get("lastName") ?? ""),
        mobile: String(fd.get("mobile") ?? ""),
        nationalId: String(fd.get("nationalId") ?? ""),
        birthDate: String(fd.get("birthDate") ?? ""),
        ageGroup: String(fd.get("ageGroup") ?? "ADULTS"),
        password,
        locale: locale === "fa" ? "FA" : "EN",
        acceptTerms: true,
      });
      setTarget(portalTarget(locale, res.redirectTo));
    } catch (error) {
      setFields(fieldErrors(error));
      flash.setError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Flash error={flash.error} ok={null} onClear={flash.clear} locale={locale} />
      {localError && <Notice tone="bad">{localError}</Notice>}
      <PortalRedirect to={target} locale={locale} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.auth.firstName} error={fields.firstName}>
          {(id) => <input id={id} name="firstName" className="input" required maxLength={60} autoComplete="given-name" />}
        </Field>
        <Field label={t.auth.lastName} error={fields.lastName}>
          {(id) => <input id={id} name="lastName" className="input" required maxLength={60} autoComplete="family-name" />}
        </Field>
        <Field label={t.forms.mobile} hint={t.forms.mobileHint} error={fields.mobile}>
          {(id) => <input id={id} name="mobile" className="input" required dir="ltr" inputMode="tel" maxLength={20} autoComplete="tel" />}
        </Field>
        <Field label={t.auth.nationalId} error={fields.nationalId}>
          {(id) => <input id={id} name="nationalId" className="input" dir="ltr" inputMode="numeric" maxLength={10} />}
        </Field>
        <Field label={t.auth.birthDate} error={fields.birthDate}>
          {(id) => <input id={id} name="birthDate" type="date" className="input" dir="ltr" />}
        </Field>
        <Field label={t.auth.ageGroup} error={fields.ageGroup}>
          {(id) => (
            <select id={id} name="ageGroup" className="select" defaultValue="ADULTS">
              <option value="ADULTS">{t.courses.ageNames.ADULTS}</option>
              <option value="TEENAGERS">{t.courses.ageNames.TEENAGERS}</option>
              <option value="CHILDREN">{t.courses.ageNames.CHILDREN}</option>
            </select>
          )}
        </Field>
        <Field label={t.auth.password} hint={t.auth.passwordHint} error={fields.password}>
          {(id) => <input id={id} name="password" type="password" className="input" required minLength={8} maxLength={200} autoComplete="new-password" dir="ltr" />}
        </Field>
        <Field label={t.auth.confirmPassword} error={fields.confirmPassword}>
          {(id) => <input id={id} name="confirmPassword" type="password" className="input" required minLength={8} maxLength={200} autoComplete="new-password" dir="ltr" />}
        </Field>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="acceptTerms" className="mt-1 size-4 accent-[var(--color-orange)]" />
        <span>
          {t.auth.acceptTerms}{" "}
          <a className="link" href={`${prefix}/terms`} target="_blank" rel="noreferrer">
            {t.legal.termsTitle}
          </a>{" "}
          ·{" "}
          <a className="link" href={`${prefix}/privacy`} target="_blank" rel="noreferrer">
            {t.legal.privacyTitle}
          </a>
        </span>
      </label>
      <button type="submit" className="btn w-full" disabled={busy || target !== null}>
        {busy ? t.auth.registering : t.auth.register}
      </button>
      <p className="text-center text-sm muted">
        {t.auth.haveAccount}{" "}
        <a className="link" href={`${prefix}/login${suffix}`}>
          {t.auth.loginLink}
        </a>
      </p>
    </form>
  );
}

export function ForgotForm({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const flash = useFlash();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    setBusy(true);
    flash.clear();
    try {
      await apiPost("auth/recovery/request", { identifier: String(fd.get("identifier") ?? "") });
      setSent(true);
    } catch (error) {
      flash.setError(error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <Flash error={flash.error} ok={null} onClear={flash.clear} locale={locale} />
      {sent ? (
        <Notice tone="ok">{t.auth.forgotSent}</Notice>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label={t.auth.identifier}>
            {(id) => <input id={id} name="identifier" className="input" required dir="ltr" inputMode="numeric" maxLength={40} autoComplete="username" />}
          </Field>
          <button type="submit" className="btn w-full" disabled={busy}>
            {busy ? t.common.sending : t.auth.forgotSubmit}
          </button>
        </form>
      )}
      <p className="text-sm muted">{t.auth.contactAdmin}</p>
    </div>
  );
}

export function ResetForm({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const flash = useFlash();
  const [fields, setFields] = useState<Record<string, string>>({});
  const prefix = locale === "en" ? "/en" : "";
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("token");
    if (fromUrl) setToken(fromUrl);
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    setBusy(true);
    flash.clear();
    setFields({});
    try {
      await apiPost("auth/recovery/complete", { token, newPassword: String(fd.get("newPassword") ?? "") });
      setDone(true);
    } catch (error) {
      setFields(fieldErrors(error));
      flash.setError(error);
    } finally {
      setBusy(false);
    }
  }
  if (done) {
    return (
      <Notice tone="ok">
        {t.auth.resetDone}{" "}
        <a className="link font-semibold" href={`${prefix}/login`}>
          {t.auth.login}
        </a>
      </Notice>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <Flash error={flash.error} ok={null} onClear={flash.clear} locale={locale} />
      <Field label={t.auth.token}>
        {(id) => <input id={id} className="input font-mono" dir="ltr" value={token} onChange={(e) => setToken(e.target.value)} required minLength={10} maxLength={200} />}
      </Field>
      <Field label={t.auth.newPassword} hint={t.auth.passwordHint} error={fields.newPassword}>
        {(id) => <input id={id} name="newPassword" type="password" className="input" required minLength={8} maxLength={200} autoComplete="new-password" dir="ltr" />}
      </Field>
      <button type="submit" className="btn w-full" disabled={busy}>
        {busy ? t.common.saving : t.auth.completeReset}
      </button>
    </form>
  );
}

/** Decorative, accessible auth side panel shared by all account pages. */
export function AuthAside({ locale, title, lead }: { locale: Locale; title: string; lead: string }) {
  return (
    <div className="relative overflow-hidden bg-charcoal p-8 text-ivory">
      <div className="arch absolute inset-0 opacity-90" aria-hidden="true" />
      <svg viewBox="0 0 120 160" className="relative mb-6 h-28 w-auto" aria-hidden="true">
        <path d="M10 160V70C10 40 35 22 60 0c25 22 50 40 50 70v90H88V74c0-16-10-26-28-40-18 14-28 24-28 40v86z" fill="none" stroke="var(--color-orange)" strokeWidth="3" />
        <path d="M30 160V76c0-12 12-22 30-36 18 14 30 24 30 36v84" fill="none" stroke="var(--color-gold)" strokeWidth="1.5" opacity="0.7" />
        <circle cx="60" cy="96" r="9" fill="var(--color-orange)" opacity="0.85" />
        <path d="M60 96v34" stroke="var(--color-orange)" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <p className="relative text-xs text-gold">{locale === "fa" ? "آموزشگاه زبان فراست‌پژوه — تبریز" : "Ferasat Pajouh Language Academy — Tabriz"}</p>
      <h2 className="display relative mt-2 text-2xl md:text-3xl">{title}</h2>
      <p className="relative mt-3 max-w-sm text-ivory/80">{lead}</p>
      <div className="relative mt-8 grid grid-cols-2 gap-2 text-xs text-ivory/70">
        {(locale === "fa" ? ["شش سطح CEFR", "انگلیسی و ترکی استانبولی", "حضوری و آنلاین", "پنل شخصی یادگیری"] : ["Six CEFR levels", "English & Turkish", "In person & online", "Personal learning portal"]).map((item) => (
          <span key={item} className="rounded border border-ivory/15 px-2.5 py-2">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
