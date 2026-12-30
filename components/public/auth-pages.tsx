import type { Locale } from "@/content/levels";
import { SITE } from "@/lib/content/site";
import { AuthAside, ForgotForm, LoginForm, RegisterForm, ResetForm } from "./auth-forms";

function AuthLayout({ locale, title, lead, children }: { locale: Locale; title: string; lead: string; children: React.ReactNode }) {
  const t = SITE[locale];
  return (
    <div className="mx-auto grid max-w-5xl gap-0 px-5 py-10 md:px-8 md:py-14 lg:grid-cols-[1fr_1.1fr]">
      <div className="hidden lg:grid"><AuthAside locale={locale} title={title} lead={lead} /></div>
      <section className="card min-w-0 rounded-s-none p-6 md:p-8" style={{ borderRadius: 0 }}>
        {children}
        {process.env.FERASAT_DEMO === "1" && <p className="mt-6 border-t pt-4 text-xs muted rule">{t.footer.demoNotice}</p>}
      </section>
    </div>
  );
}

export function LoginPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  return (
    <AuthLayout locale={locale} title={t.auth.loginTitle} lead={t.auth.loginLead}>
      <h1 className="mb-1 text-2xl font-bold">{t.auth.loginTitle}</h1>
      <p className="mb-5 text-sm muted">{t.auth.loginLead}</p>
      <LoginForm locale={locale} />
    </AuthLayout>
  );
}

export function RegisterPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  return (
    <AuthLayout locale={locale} title={t.auth.registerTitle} lead={t.auth.registerLead}>
      <h1 className="mb-1 text-2xl font-bold">{t.auth.registerTitle}</h1>
      <p className="mb-5 text-sm muted">{t.auth.registerLead}</p>
      <RegisterForm locale={locale} />
    </AuthLayout>
  );
}

export function ForgotPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  return (
    <AuthLayout locale={locale} title={t.auth.forgotTitle} lead={t.auth.forgotLead}>
      <h1 className="mb-1 text-2xl font-bold">{t.auth.forgotTitle}</h1>
      <p className="mb-5 text-sm muted">{t.auth.forgotLead}</p>
      <ForgotForm locale={locale} />
    </AuthLayout>
  );
}

export function ResetPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  return (
    <AuthLayout locale={locale} title={t.auth.tokenTitle} lead={t.auth.tokenLead}>
      <h1 className="mb-1 text-2xl font-bold">{t.auth.tokenTitle}</h1>
      <p className="mb-5 text-sm muted">{t.auth.tokenLead}</p>
      <ResetForm locale={locale} />
    </AuthLayout>
  );
}
