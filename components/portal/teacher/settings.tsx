"use client";
import { PushControl } from "@/components/portal/PushControl";

import { useState, type FormEvent, useEffect } from "react";
import type { Locale } from "@/content/levels";
import { apiPost, useApi } from "@/lib/client/api";
import { FlashBar, Panel, useAct, type Rec } from "../ui";
import { applyStoredTheme, type PortalUser } from "../PortalShell";

const THEMES: { value: string; fa: string; en: string }[] = [
  { value: "system", fa: "پیروی از سیستم", en: "Follow system" },
  { value: "light", fa: "روشن", en: "Light" },
  { value: "dark", fa: "تیره", en: "Dark" },
  { value: "ivory", fa: "عاجی (روشن)", en: "Ivory (light)" },
  { value: "bazaar-night", fa: "شب بازار (تیره)", en: "Bazaar night (dark)" },
  { value: "turquoise", fa: "فیروزه‌ای (روشن)", en: "Turquoise (light)" },
];

export function TeacherSettings({ locale, user }: { locale: Locale; user: PortalUser }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("teacher/settings");
  const act = useAct();
  const [form, setForm] = useState({
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email ?? "",
    locale: (user.locale === "EN" ? "EN" : "FA") as "FA" | "EN",
    theme: user.theme || "system",
    notifyInApp: user.notifyInApp ?? true,
    bioFa: "",
    bioEn: "",
  });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (hydrated || !q.data) return;
    const {bioFa,bioEn}=q.data;
    setForm(f=>({...f,bioFa:bioFa??"",bioEn:bioEn??""}));
    setHydrated(true);
  }, [q.data, hydrated]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await act.run(() => apiPost("teacher/settings", {
      firstName: form.firstName,
      lastName: form.lastName,
      email: form.email,
      locale: form.locale,
      theme: form.theme,
      notifyInApp: form.notifyInApp,
      bioFa: form.bioFa,
      bioEn: form.bioEn,
    }), T("تنظیمات ذخیره شد.", "Settings saved."));
    if (ok) {
      try { window.localStorage.setItem("ferasat-theme", form.theme); } catch { /* storage may be unavailable */ }
      applyStoredTheme(form.theme);
      const nextLocale = form.locale === "EN" ? "en" : "fa";
      if (nextLocale !== locale) {
        const path = window.location.pathname;
        const target = nextLocale === "en" ? `/en${path.startsWith("/en") ? path.slice(3) : path}` : path.replace(/^\/en(?=\/|$)/, "") || "/";
        window.location.href = target;
      }
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Panel title={T("مشخصات و ترجیحات", "Profile & preferences")}>
        <FlashBar act={act} locale={locale} />
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="ts-first">{T("نام", "First name")}</label>
            <input id="ts-first" className="input" required maxLength={60} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="ts-last">{T("نام خانوادگی", "Last name")}</label>
            <input id="ts-last" className="input" required maxLength={60} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="ts-email">{T("رایانامه (اختیاری)", "Email (optional)")}</label>
            <input id="ts-email" type="email" className="input" dir="ltr" maxLength={120} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="ts-bio-fa">{T("بیوگرافی (فارسی)", "Bio (Persian)")}</label>
            <textarea id="ts-bio-fa" className="textarea" rows={3} maxLength={2000} value={form.bioFa} onChange={(e) => setForm({ ...form, bioFa: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="ts-bio-en">{T("بیوگرافی (انگلیسی)", "Bio (English)")}</label>
            <textarea id="ts-bio-en" className="textarea" rows={3} maxLength={2000} value={form.bioEn} onChange={(e) => setForm({ ...form, bioEn: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="ts-locale">{T("زبان سامانه", "Interface language")}</label>
            <select id="ts-locale" className="select" value={form.locale} onChange={(e) => setForm({ ...form, locale: e.target.value as "FA" | "EN" })}>
              <option value="FA">فارسی</option>
              <option value="EN">English</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ts-theme">{T("پوستهٔ نمایش", "Theme")}</label>
            <select id="ts-theme" className="select" value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value })}>
              {THEMES.map((t) => (
                <option key={t.value} value={t.value}>{T(t.fa, t.en)}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-5 sm:col-span-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--color-orange)]" checked={form.notifyInApp} onChange={(e) => setForm({ ...form, notifyInApp: e.target.checked })} />
              {T("اعلان درون‌برنامه‌ای", "In-app notifications")}
            </label>
            <PushControl locale={locale} />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className="btn" disabled={!hydrated||act.busy}>{T("ذخیرهٔ تنظیمات", "Save settings")}</button>
          </div>
        </form>
      </Panel>
      <div>
        <Panel title={T("راهنما", "Notes")}>
          <ul className="list-disc space-y-2 ps-5 text-sm muted">
            <li>{T("شمارهٔ همراه شما شناسهٔ ورود به سامانه است.", "Your mobile number is your sign-in identifier.")}</li>
            <li>{T("برای تغییر گذرواژه از صفحهٔ ورود گزینهٔ «فراموشی گذرواژه» را بزنید.", "To change your password, use “Forgot password” on the sign-in page.")}</li>
            <li>{T("بیوگرافی شما در فهرست مدرسان عمومی نمایش داده می‌شود (اگر منتشر شود).", "Your bio may appear in the public teacher directory.")}</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}
