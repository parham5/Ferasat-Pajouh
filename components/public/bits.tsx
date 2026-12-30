import type { ReactNode } from "react";
import type { Locale } from "@/content/levels";
import { SITE } from "@/lib/content/site";
import { CONTACT } from "@/content/academy";
import { href } from "@/components/site/paths";

export function Breadcrumbs({ locale, items }: { locale: Locale; items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label={locale === "fa" ? "مسیر صفحه" : "Breadcrumb"} className="mb-5 text-sm muted">
      <ol className="flex flex-wrap items-center gap-1.5">
        <li>
          <a className="link" href={href(locale, "/")}>
            {SITE[locale].nav.home}
          </a>
        </li>
        {items.map((item) => (
          <li key={`${item.href ?? ""}-${item.label}`} className="flex items-center gap-1.5">
            <span aria-hidden="true">/</span>
            {item.href ? (
              <a className="link" href={item.href}>
                {item.label}
              </a>
            ) : (
              <span aria-current="page">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHero({ eyebrow, title, lead, children }: { eyebrow?: string; title: string; lead?: string; children?: ReactNode }) {
  return (
    <header className="relative overflow-hidden border-b bg-charcoal text-ivory rule">
      <div className="arch pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="pattern-brick pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
      <div className="relative mx-auto max-w-5xl px-5 py-12 md:px-8 md:py-16">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="display max-w-3xl text-3xl md:text-5xl">{title}</h1>
        {lead && <p className="mt-4 max-w-2xl text-lg text-ivory/80">{lead}</p>}
        {children}
      </div>
    </header>
  );
}

export function CtaBand({ locale, title, lead }: { locale: Locale; title?: string; lead?: string }) {
  const t = SITE[locale];
  return (
    <section className="card-quiet arch mt-10 flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
      <div>
        <h2 className="text-xl font-bold">{title ?? (locale === "fa" ? "برای انتخاب مسیر درست، با ما گفت‌وگو کنید" : "Let's talk about the right path for you")}</h2>
        <p className="mt-1 text-sm muted">{lead ?? (locale === "fa" ? "مشاورهٔ تلفنی، درخواست ثبت‌نام یا آزمون تعیین سطح آنلاین — هر کدام که برایتان راحت‌تر است." : "A phone consultation, a registration request or the online placement test — whichever suits you.")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a className="btn" href={href(locale, "/consultation")}>
          {t.forms.consultTitle}
        </a>
        <a className="btn btn-outline" href={href(locale, "/placement")}>
          {t.home.placementCta}
        </a>
        {CONTACT.phone && (
          <a className="btn btn-dark" href={`tel:${CONTACT.phone}`} dir="ltr">
            {CONTACT.phone}
          </a>
        )}
      </div>
    </section>
  );
}

export function Prose({ blocks }: { blocks: string[] }) {
  return (
    <div className="space-y-4 text-[1.02rem] leading-8">
      {blocks.map((p) => (
        <p key={p}>{p}</p>
      ))}
    </div>
  );
}

export function LinkCard({ href: to, title, body, icon }: { href: string; title: string; body?: string; icon?: ReactNode }) {
  return (
    <a href={to} className="card block p-5 transition-colors hover:border-orange">
      <div className="flex items-start gap-3">
        {icon && <span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange">{icon}</span>}
        <div>
          <h3 className="font-bold">{title}</h3>
          {body && <p className="mt-1 text-sm muted">{body}</p>}
        </div>
      </div>
    </a>
  );
}
