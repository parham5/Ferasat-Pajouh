import Image from "next/image";
import type { Locale } from "@/content/levels";
import { SITE } from "@/lib/content/site";
import { FAQ_ITEMS } from "@/lib/content/faq";
import { GALLERY } from "@/lib/content/editorial";
import { CONTACT } from "@/content/academy";
import { href } from "@/components/site/paths";
import { Breadcrumbs, CtaBand, LinkCard, PageHero, Prose } from "./bits";
import { AppointmentForm, ConsultForm, ContactForm, PhoneActions, SelfPlacement, VerifyForm } from "./forms";
import { Icon } from "@/components/ui/kit";

export function AboutPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  return (
    <>
      <PageHero eyebrow={fa ? "درباره ما" : "About us"} title={t.about.title} lead={t.about.lead} />
      <div className="mx-auto max-w-5xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.nav.about }]} />
        <div className="grid gap-5 md:grid-cols-2">
          {t.about.sections.map((s, i) => (
            <section key={s.title} className="card p-5">
              <span className="eyebrow" dir="ltr">
                0{i + 1}
              </span>
              <h2 className="mt-1 text-xl font-bold">{s.title}</h2>
              <p className="mt-2 muted">{s.body}</p>
            </section>
          ))}
        </div>

        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <section className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
              <Icon name="check" className="size-5 text-turquoise" />
              {t.about.factsTitle}
            </h2>
            <ul className="space-y-2 text-sm">
              {t.about.facts.map((fact) => (
                <li key={fact} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-orange" aria-hidden="true" />
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="card-quiet p-5">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
              <Icon name="lock" className="size-5 text-gold" />
              {t.about.pendingTitle}
            </h2>
            <p className="text-sm muted">{t.about.pendingBody}</p>
            <div className="mt-4">
              <PhoneActions locale={locale} />
            </div>
          </section>
        </div>

        <section id="testimonials" className="mt-10">
          <h2 className="mb-3 text-xl font-bold">{t.about.testimonialTitle}</h2>
          <div className="card border-dashed p-6 text-sm muted">{t.about.testimonialEmpty}</div>
        </section>

        <CtaBand locale={locale} />
      </div>
    </>
  );
}

export function AcademyIntroPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  const pillars = [
    { icon: "book", title: fa ? "دوره‌های شش‌سطحی" : "Six-level courses", body: fa ? "انگلیسی و ترکی استانبولی از A1 تا C2 برای کودکان، نوجوانان و بزرگسالان." : "English and Istanbul Turkish from A1 to C2 for children, teenagers and adults.", to: href(locale, "/courses") },
    { icon: "task", title: fa ? "کلاس‌های چهارگانه" : "Four class types", body: fa ? "خصوصی، گروهی، حضوری و آنلاین؛ انتخاب با توجه به هدف و شرایط شما." : "Private, group, in-person and online — chosen around your goal and circumstances.", to: href(locale, "/courses" ) },
    { icon: "chart", title: fa ? "پلتفرم یادگیری" : "Learning platform", body: fa ? "کلاس‌ها، تکالیف، آزمون‌ها، کارنامه، گواهی و شهریه در یک پنل شخصی." : "Classes, assignments, exams, report cards, certificates and tuition in one personal portal.", to: href(locale, "/about") },
    { icon: "spark", title: fa ? "آکادمی مجازی" : "Virtual academy", body: fa ? "فضایی سه‌بعدی و مستقل برای مرور مسیر یادگیری، مهارت‌ها و دستاوردها." : "An independent 3D space to revisit your learning path, skills and achievements.", to: href(locale, "/virtual-academy") },
  ];
  return (
    <>
      <PageHero
        eyebrow={fa ? "معرفی آموزشگاه" : "Academy introduction"}
        title={fa ? "آموزشگاهی که مسیر زبان را روشن می‌کند" : "An academy that makes the language path clear"}
        lead={t.about.lead}
      />
      <div className="mx-auto max-w-5xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: fa ? "معرفی آموزشگاه" : "Academy introduction" }]} />
        <div className="grid gap-4 sm:grid-cols-2">
          {pillars.map((p) => (
            <LinkCard key={p.title} href={p.to} title={p.title} body={p.body} icon={<Icon name={p.icon} />} />
          ))}
        </div>
        <section className="card mt-8 p-6">
          <h2 className="text-xl font-bold">{fa ? "روش کار ما" : "How we work"}</h2>
          <ol className="mt-4 grid gap-4 md:grid-cols-3">
            {(fa
              ? [
                  ["۱. آشنایی و تعیین سطح", "مشاورهٔ تلفنی یا آزمون تعیین سطح آنلاین به شما کمک می‌کند نقطهٔ شروع را پیدا کنید."],
                  ["۲. انتخاب دوره و کلاس", "بر اساس سطح، گروه سنی و نوع کلاس، دورهٔ مناسب را انتخاب و درخواست ثبت‌نام را ارسال می‌کنید."],
                  ["۳. یادگیری و پیگیری", "در پنل شخصی، برنامهٔ کلاس‌ها، تکالیف، آزمون‌ها و کارنامهٔ تحلیلی خود را می‌بینید."],
                ]
              : [
                  ["1. Meet and place", "A phone consultation or the online placement test helps you find your starting point."],
                  ["2. Choose a course and class", "Based on level, age group and class type you choose a course and send a registration request."],
                  ["3. Learn and follow up", "Your personal portal shows your class schedule, assignments, exams and analytical report card."],
                ]
            ).map(([title, body]) => (
              <li key={title}>
                <h3 className="font-bold">{title}</h3>
                <p className="mt-1 text-sm muted">{body}</p>
              </li>
            ))}
          </ol>
        </section>
        <CtaBand locale={locale} />
      </div>
    </>
  );
}

export function FaqPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  return (
    <>
      <PageHero eyebrow="FAQ" title={locale === "fa" ? "پرسش‌های پرتکرار" : "Frequently asked questions"} lead={locale === "fa" ? "پاسخ پرسش‌هایی دربارهٔ ثبت‌نام، سطح‌ها، کلاس‌ها، آزمون‌ها، شهریه و پلتفرم." : "Answers about enrolment, levels, classes, exams, tuition and the platform."} />
      <div className="mx-auto max-w-4xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.nav.faq }]} />
        <div className="space-y-3">
          {FAQ_ITEMS.map((item) => (
            <details key={item.qEn} className="card group p-0">
              <summary className="flex items-center justify-between gap-3 px-5 py-4 font-semibold">
                <span>
                  <span className="badge me-2 align-middle">{locale === "fa" ? item.categoryFa : item.categoryEn}</span>
                  {locale === "fa" ? item.qFa : item.qEn}
                </span>
                <Icon name="plus" className="size-4 shrink-0 transition-transform group-open:rotate-45" />
              </summary>
              <p className="border-t px-5 py-4 text-sm leading-8 muted rule">{locale === "fa" ? item.aFa : item.aEn}</p>
            </details>
          ))}
        </div>
        <CtaBand locale={locale} />
      </div>
    </>
  );
}

export function GalleryPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  return (
    <>
      <PageHero
        eyebrow={fa ? "گالری" : "Gallery"}
        title={fa ? "گالری تصاویر و ویدئو" : "Photo and video gallery"}
        lead={fa ? "نماهای سه‌بعدی گذر زبان‌ها: ورودی و شش طاق CEFR و حیاط آموزشگاه." : "3D views of the Passage of Languages: the entrance, six CEFR vaults and the academy courtyard."}
      />
      <div className="mx-auto max-w-6xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.nav.gallery }]} />
        <p className="card-quiet mb-6 p-4 text-sm muted">
          {fa
            ? "تصاویر زیر رندرهای سه‌بعدی طراحی معماری پلتفرم هستند و عکس واقعی ساختمان آموزشگاه نیستند. عکس یا ویدئوی واقعی از آموزشگاه هنوز در دسترس قرار نگرفته است."
            : "The images below are 3D renders of the platform's architectural design, not photographs of the academy building. Authentic photos or videos of the academy have not been supplied yet."}
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GALLERY.map((g) => {
            const src = g.stop === 0 ? `/plates/stop-0-${locale}-wide.webp` : `/plates/stop-${g.stop}-wide.webp`;
            return (
              <figure key={g.stop} className="card overflow-hidden">
                <div className="relative aspect-[16/10] w-full">
                  <Image src={src} alt={fa ? g.captionFa : g.captionEn} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover" />
                </div>
                <figcaption className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
                  <span>{fa ? g.captionFa : g.captionEn}</span>
                  <span className="badge badge-orange" dir="ltr">
                    {g.stop === 0 ? "STOP 0" : `STOP ${g.stop}`}
                  </span>
                </figcaption>
              </figure>
            );
          })}
        </div>
        <section className="mt-8">
          <h2 className="mb-2 text-xl font-bold">{fa ? "ویدئو" : "Video"}</h2>
          <p className="card border-dashed p-6 text-sm muted">
            {fa ? "ویدئوی تأییدشده‌ای از آموزشگاه موجود نیست. تجربهٔ تعاملی سه‌بعدی را می‌توانید در صفحهٔ اصلی یا آکادمی مجازی ببینید." : "There is no approved academy video yet. You can experience the interactive 3D passage on the homepage or in the virtual academy."}
          </p>
        </section>
        <CtaBand locale={locale} />
      </div>
    </>
  );
}

export function ContactPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  return (
    <>
      <PageHero eyebrow={t.nav.contact} title={fa ? "با آموزشگاه در تماس باشید" : "Get in touch with the academy"} lead={fa ? "تلفنی تماس بگیرید، پیام بفرستید یا فرم زیر را پر کنید. پیام‌های فرم در پنل مدیریت آموزشگاه ثبت می‌شود." : "Call, send a message, or fill in the form below. Form messages are recorded in the academy's administration panel."} />
      <div className="mx-auto grid max-w-5xl gap-8 px-5 py-10 md:px-8 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <Breadcrumbs locale={locale} items={[{ label: t.nav.contact }]} />
          <div className="card space-y-4 p-5">
            <h2 className="text-lg font-bold">{t.footer.contact}</h2>
            {CONTACT.phone && (
              <p className="flex items-center gap-2 text-lg font-semibold" dir="ltr">
                <Icon name="phone" className="size-5 text-orange" />
                {CONTACT.phone}
              </p>
            )}
            <p className="flex items-center gap-2 text-sm muted">
              <Icon name="building" className="size-4" />
              {t.footer.location}
            </p>
            <p className="text-sm muted">{t.footer.noPublicFields}</p>
            <PhoneActions locale={locale} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a className="btn btn-outline" href={href(locale, "/consultation")}>
              {t.forms.consultTitle}
            </a>
            <a className="btn btn-outline" href={href(locale, "/placement")}>
              {t.forms.placementTitle}
            </a>
          </div>
        </div>
        <section className="card p-5 md:p-6">
          <h2 className="text-lg font-bold">{t.forms.contactTitle}</h2>
          <p className="mb-4 mt-1 text-sm muted">{t.forms.contactLead}</p>
          <ContactForm locale={locale} />
        </section>
      </div>
    </>
  );
}

export function ConsultationPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  return (
    <>
      <PageHero eyebrow={t.forms.consultTitle} title={fa ? "درخواست مشاورهٔ رایگان" : "Request a free consultation"} lead={t.forms.consultLead} />
      <div className="mx-auto grid max-w-5xl gap-8 px-5 py-10 md:px-8 lg:grid-cols-[1.2fr_1fr]">
        <section className="card p-5 md:p-6">
          <Breadcrumbs locale={locale} items={[{ label: t.forms.consultTitle }]} />
          <ConsultForm locale={locale} />
        </section>
        <aside className="card-quiet h-fit space-y-4 p-5">
          <h2 className="font-bold">{fa ? "ترجیح می‌دهید تلفنی صحبت کنید؟" : "Prefer to talk by phone?"}</h2>
          <PhoneActions locale={locale} />
          <p className="text-sm muted">{fa ? "مشاورهٔ تلفنی در روزهای کاری پاسخ داده می‌شود. اگر خارج از ساعت کاری تماس بگیرید، درخواست مشاوره‌تان در پنل آموزشگاه ثبت می‌شود تا با شما تماس بگیریم." : "Phone consultations are answered on working days. If you call outside working hours, a consultation request is recorded for the academy to call you back."}</p>
        </aside>
      </div>
    </>
  );
}

export function PlacementPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  return (
    <>
      <PageHero eyebrow={t.placement.title} title={fa ? "سطح خود را پیدا کنید" : "Find your level"} lead={t.placement.lead} />
      <div className="mx-auto max-w-5xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.placement.title }]} />
        <section className="mb-10" id="self-test">
          <h2 className="text-2xl font-bold">{t.placement.selfTitle}</h2>
          <p className="mb-4 mt-1 muted">{t.placement.selfLead}</p>
          <SelfPlacement locale={locale} />
        </section>
        <section id="appointment" className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
          <div className="card-quiet h-fit space-y-3 p-5">
            <h2 className="text-xl font-bold">{t.placement.examTitle}</h2>
            <p className="text-sm muted">{t.placement.examLead}</p>
            <a className="btn" href={`${href(locale, "/login")}?next=${encodeURIComponent(href(locale, "/student/exams"))}`}>
              {t.placement.loginToTake}
            </a>
            <p className="pt-2 text-sm font-semibold">{t.placement.appointmentTitle}</p>
            <p className="text-sm muted">{t.forms.placementLead}</p>
            <PhoneActions locale={locale} />
          </div>
          <div className="card p-5 md:p-6">
            <h2 className="mb-4 text-xl font-bold">{t.placement.appointmentTitle}</h2>
            <AppointmentForm locale={locale} />
          </div>
        </section>
      </div>
    </>
  );
}

export function VerifyPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  return (
    <>
      <PageHero eyebrow={locale === "fa" ? "استعلام" : "Verification"} title={t.verify.title} lead={t.verify.lead} />
      <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.verify.title }]} />
        <div className="card p-5 md:p-6">
          <VerifyForm locale={locale} />
        </div>
      </div>
    </>
  );
}

export function LegalPage({ locale, kind }: { locale: Locale; kind: "privacy" | "terms" }) {
  const t = SITE[locale];
  const privacy = kind === "privacy";
  const sections = privacy ? t.legal.privacy : t.legal.terms;
  const title = privacy ? t.legal.privacyTitle : t.legal.termsTitle;
  return (
    <>
      <PageHero eyebrow={locale === "fa" ? "قوانین" : "Legal"} title={title} lead={privacy ? t.legal.privacyLead : t.legal.termsLead} />
      <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: title }]} />
        <div className="space-y-6">
          {sections.map((s, i) => (
            <section key={s.title} className="card p-5">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <span className="badge badge-orange" dir="ltr">
                  {i + 1}
                </span>
                {s.title}
              </h2>
              <p className="mt-2 leading-8 muted">{s.body}</p>
            </section>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-3 text-sm">
          <a className="link" href={href(locale, privacy ? "/terms" : "/privacy")}>
            {privacy ? t.legal.termsTitle : t.legal.privacyTitle}
          </a>
          {CONTACT.phone && (
            <a className="link" href={`tel:${CONTACT.phone}`} dir="ltr">
              {CONTACT.phone}
            </a>
          )}
        </div>
      </div>
    </>
  );
}

export function StatePage({ locale, kind }: { locale: Locale; kind: "offline" | "maintenance" | "notFound" | "error" }) {
  const t = SITE[locale];
  const map = {
    offline: { icon: "globe", title: t.errors.offlineTitle, body: t.errors.offlineBody, code: "OFFLINE" },
    maintenance: { icon: "shield", title: t.errors.maintenanceTitle, body: t.errors.maintenanceBody, code: "MAINTENANCE" },
    notFound: { icon: "help", title: t.errors.notFoundTitle, body: t.errors.notFoundBody, code: "404" },
    error: { icon: "flag", title: t.errors.errorTitle, body: t.errors.errorBody, code: "ERROR" },
  }[kind];
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-5 py-20 text-center">
      <p className="eyebrow" dir="ltr">
        {map.code}
      </p>
      <div className="arch mt-4 grid size-24 place-items-center rounded-full border border-orange/40 text-orange">
        <Icon name={map.icon} className="size-10" />
      </div>
      <h1 className="display mt-6 text-3xl md:text-4xl">{map.title}</h1>
      <p className="mt-3 muted">{map.body}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <a className="btn" href={href(locale, "/")}>
          {t.errors.homeLink}
        </a>
        <a className="btn btn-outline" href={href(locale, "/courses")}>
          {t.nav.courses}
        </a>
        <a className="btn btn-outline" href={href(locale, "/verify")}>
          {t.errors.verifyLink}
        </a>
      </div>
    </div>
  );
}

export function ProsePage({ title, blocks }: { title: string; blocks: string[] }) {
  return (
    <>
      <PageHero title={title} />
      <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
        <Prose blocks={blocks} />
      </div>
    </>
  );
}
