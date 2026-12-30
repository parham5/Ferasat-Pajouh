import { href } from "@/components/site/paths";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import type { Locale } from "@/content/levels";
import { SITE } from "@/lib/content/site";
import { getSetting } from "@/lib/services/settings";
import { getHeaderUser } from "@/components/site/server";
import { SiteShell } from "@/components/site/SiteShell";
import {
  AboutPage,
  AcademyIntroPage,
  ConsultationPage,
  ContactPage,
  FaqPage,
  GalleryPage,
  LegalPage,
  PlacementPage,
  StatePage,
  VerifyPage,
} from "./pages-core";
import { CatalogPage, CourseDetailPage, FinderPage, LandingPage, isLandingKey } from "./pages-courses";
import { ArticlePage, ArticlesPage, NewsDetailPage, NewsPage, TeacherDetailPage, TeachersPage } from "./pages-people";
import { ForgotPage, LoginPage, RegisterPage, ResetPage } from "./auth-pages";
import { VirtualAcademyLoader } from "@/components/virtual/VirtualAcademyLoader";

export type PublicSlug = string[];

/** Resolves a localised path into its rendered page. Returns null when the path is not a public page. */
async function resolvePage(locale: Locale, slug: string[]): Promise<ReactNode | null> {
  const [first, second, ...rest] = slug;
  if (!first) return null;
  if (rest.length > 0) return null;

  switch (first) {
    case "about":
      return second ? null : <AboutPage locale={locale} />;
    case "academy":
      return second ? null : <AcademyIntroPage locale={locale} />;
    case "virtual-academy":
      return second ? null : <VirtualAcademyLoader locale={locale} />;
    case "courses":
      if (!second) return <CatalogPage locale={locale} />;
      return isLandingKey(second) ? <LandingPage locale={locale} landing={second} /> : <CourseDetailPage locale={locale} slug={second} />;
    case "finder":
    case "course-finder":
      return second ? null : <FinderPage locale={locale} />;
    case "teachers":
      return second ? <TeacherDetailPage locale={locale} /> : <TeachersPage locale={locale} />;
    case "articles":
      return second ? <ArticlePage locale={locale} slug={second} /> : <ArticlesPage locale={locale} />;
    case "news":
      return second ? <NewsDetailPage locale={locale} id={second} /> : <NewsPage locale={locale} />;
    case "gallery":
      return second ? null : <GalleryPage locale={locale} />;
    case "faq":
      return second ? null : <FaqPage locale={locale} />;
    case "contact":
      return second ? null : <ContactPage locale={locale} />;
    case "consultation":
      return second ? null : <ConsultationPage locale={locale} />;
    case "placement":
      if (!second) return <PlacementPage locale={locale} />;
      // The appointment form lives on the placement page (#appointment); /placement/appointment renders the same page.
      return second === "appointment" || second === "test" || second === "exam" ? <PlacementPage locale={locale} /> : null;
    case "verify":
      return second ? null : <VerifyPage locale={locale} />;
    case "login":
      return second ? null : <LoginPage locale={locale} />;
    case "register":
      return second ? null : <RegisterPage locale={locale} />;
    case "forgot-password":
      return second ? null : <ForgotPage locale={locale} />;
    case "reset-password":
      return second ? null : <ResetPage locale={locale} />;
    case "privacy":
      return second ? null : <LegalPage locale={locale} kind="privacy" />;
    case "terms":
      return second ? null : <LegalPage locale={locale} kind="terms" />;
    case "maintenance":
      return second ? null : <StatePage locale={locale} kind="maintenance" />;
    case "offline":
      return second ? null : <StatePage locale={locale} kind="offline" />;
    default:
      return null;
  }
}

/** Server entry used by both catch-all route files. Renders the page inside the public chrome, or returns null for 404. */
export async function renderPublicPage(locale: Locale, slug: string[]): Promise<ReactNode | null> {
  const first = slug[0];
  const gateExempt = first === "login" || first === "maintenance" || first === "reset-password" || first === "forgot-password";
  let maintenance = false;
  if (!gateExempt) {
    try {
      const config = await getSetting("site.config", { maintenance: false, allowRegistration: true, demoNotice: true });
      maintenance = Boolean(config.maintenance);
    } catch {
      maintenance = false;
    }
  }
  const user = await getHeaderUser();
  const isAdmin = user?.role === "ADMIN";

  if (maintenance && !isAdmin) {
    return (
      <SiteShell locale={locale} user={user}>
        <StatePage locale={locale} kind="maintenance" />
      </SiteShell>
    );
  }

  const page = await resolvePage(locale, slug);
  if (page === null) return null;
  return (
    <SiteShell locale={locale} user={user}>
      {page}
    </SiteShell>
  );
}

export async function publicMetadata(locale: Locale, slug: string[]): Promise<Metadata> {
  const t = SITE[locale];
  const fa = locale === "fa";
  const [first, second] = slug;
  const titleMap: Record<string, string> = {
    about: t.nav.about,
    academy: fa ? "معرفی آموزشگاه" : "Academy introduction",
    "virtual-academy": t.nav.academy,
    courses: t.courses.title,
    finder: t.nav.finder,
    "course-finder": t.nav.finder,
    teachers: t.nav.teachers,
    articles: t.nav.articles,
    news: t.nav.news,
    gallery: t.nav.gallery,
    faq: t.nav.faq,
    contact: t.nav.contact,
    consultation: t.forms.consultTitle,
    placement: t.placement.title,
    verify: t.errors.verifyLink,
    login: t.auth.loginTitle,
    register: t.auth.registerTitle,
    "forgot-password": t.auth.forgotTitle,
    "reset-password": t.auth.tokenTitle,
    privacy: t.legal.privacyTitle,
    terms: t.legal.termsTitle,
    maintenance: t.errors.maintenanceTitle,
    offline: t.errors.offlineTitle,
  };
  let title = first ? titleMap[first] ?? null : null;
  if (first === "courses" && second) {
    if (isLandingKey(second)) title = t.landings[second].title;
    else {
      try {
        const { prisma } = await import("@/lib/db");
        const course = await prisma.course.findFirst({ where: { slug: second, isPublished: true }, select: { titleFa: true, titleEn: true } });
        if (course) title = fa ? course.titleFa : course.titleEn;
      } catch {
        /* keep generic title */
      }
    }
  }
  const fullTitle = title ? `${title} | ${fa ? "آموزشگاه زبان فراست‌پژوه" : "Ferasat Pajouh Language Academy"}` : undefined;
  const path = `/${slug.map(encodeURIComponent).join("/")}`;
  return {
    title: fullTitle,
    alternates: {
      canonical: href(locale, path),
      languages: {
        fa: path,
        en: href("en", path),
      },
    },
  };
}
