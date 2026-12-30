import type { Locale } from "@/content/levels";
import { SITE } from "@/lib/content/site";
import { prisma } from "@/lib/db";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { href } from "@/components/site/paths";
import { Breadcrumbs, CtaBand, PageHero } from "./bits";
import { CourseCard, CourseCatalog, CourseFinder, courseHref, type PublicCourse } from "./CourseCatalog";
import { StatePage } from "./pages-core";
import { Icon } from "@/components/ui/kit";
import { CourseJsonLd } from "./CourseJsonLd";

export async function loadPublicCourses(): Promise<PublicCourse[]> {
  const rows = await prisma.course.findMany({
    where: { isPublished: true },
    include: { _count: { select: { classes: { where: { status: { in: ["PLANNED", "ACTIVE"] } } } } } },
    orderBy: [{ languageCode: "asc" }, { level: { order: "asc" } }, { ageGroup: "asc" }, { format: "asc" }],
  });
  return rows.map((c) => ({
    id: c.id,
    slug: c.slug,
    languageCode: c.languageCode,
    levelCode: c.levelCode,
    ageGroup: c.ageGroup,
    format: c.format,
    titleFa: c.titleFa,
    titleEn: c.titleEn,
    summaryFa: c.summaryFa,
    summaryEn: c.summaryEn,
    durationSessions: c.durationSessions,
    capacity: c.capacity,
    tuitionRial: c.tuitionRial,
    activeClasses: c._count.classes,
  }));
}

export async function CatalogPage({ locale, initial }: { locale: Locale; initial?: Partial<Record<"language" | "level" | "age" | "format" | "q", string>> }) {
  const t = SITE[locale];
  const courses = await loadPublicCourses();
  return (
    <>
      <PageHero eyebrow={t.nav.courses} title={t.courses.title} lead={t.courses.lead} />
      <div className="mx-auto max-w-7xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.nav.courses }]} />
        <CourseCatalog locale={locale} courses={courses} initial={initial} />
        <CtaBand locale={locale} />
      </div>
    </>
  );
}

export type LandingKey = "english" | "turkish" | "children" | "teenagers" | "adults" | "private-classes" | "group-classes" | "online-classes" | "in-person-classes";

const LANDING_FILTERS: Record<LandingKey, { languageCode?: string; ageGroup?: string; format?: string }> = {
  english: { languageCode: "en" },
  turkish: { languageCode: "tr" },
  children: { ageGroup: "CHILDREN" },
  teenagers: { ageGroup: "TEENAGERS" },
  adults: { ageGroup: "ADULTS" },
  "private-classes": { format: "PRIVATE" },
  "group-classes": { format: "GROUP" },
  "online-classes": { format: "ONLINE" },
  "in-person-classes": { format: "IN_PERSON" },
};

export function isLandingKey(value: string): value is LandingKey {
  return value in LANDING_FILTERS;
}

export async function LandingPage({ locale, landing }: { locale: Locale; landing: LandingKey }) {
  const t = SITE[locale];
  const copy = t.landings[landing];
  const filter = LANDING_FILTERS[landing];
  const all = await loadPublicCourses();
  const courses = all.filter((c) => (!filter.languageCode || c.languageCode === filter.languageCode) && (!filter.ageGroup || c.ageGroup === filter.ageGroup) && (!filter.format || c.format === filter.format));
  const fa = locale === "fa";
  const crossLinks = (Object.keys(LANDING_FILTERS) as LandingKey[]).filter((k) => k !== landing);
  return (
    <>
      <PageHero eyebrow={t.nav.courses} title={copy.title} lead={copy.lead} />
      <div className="mx-auto max-w-7xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.nav.courses, href: href(locale, "/courses") }, { label: copy.title }]} />
        <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
          <div>
            <p className="max-w-3xl text-lg leading-8">{copy.body}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <a className="btn" href={`${href(locale, "/register")}?next=${encodeURIComponent(href(locale, "/student/requests"))}`}>
                {t.courses.registerCta}
              </a>
              <a className="btn btn-outline" href={`${href(locale, "/consultation")}?language=${filter.languageCode ?? ""}`}>
                {t.courses.consultCta}
              </a>
              <a className="btn btn-outline" href={href(locale, "/placement")}>
                {t.home.placementCta}
              </a>
            </div>
            <h2 className="mb-4 mt-10 text-2xl font-bold">
              {fa ? "دوره‌های این مسیر" : "Courses on this path"} <span className="text-sm font-normal muted">({t.courses.count(courses.length)})</span>
            </h2>
            {courses.length === 0 ? (
              <div className="card p-8 text-center muted">{t.courses.empty}</div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {courses.map((c) => (
                  <CourseCard key={c.id} locale={locale} course={c} />
                ))}
              </div>
            )}
          </div>
          <aside className="card-quiet h-fit p-4">
            <h2 className="mb-2 text-sm font-bold">{fa ? "مسیرهای دیگر" : "Other paths"}</h2>
            <ul className="space-y-1.5 text-sm">
              {crossLinks.map((k) => (
                <li key={k}>
                  <a className="link" href={href(locale, `/courses/${k}`)}>
                    {t.landings[k].title}
                  </a>
                </li>
              ))}
              <li>
                <a className="link font-semibold" href={href(locale, "/courses")}>
                  {t.courses.title}
                </a>
              </li>
            </ul>
          </aside>
        </div>
      </div>
    </>
  );
}

export async function CourseDetailPage({ locale, slug }: { locale: Locale; slug: string }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  const course = await prisma.course.findFirst({
    where: { slug, isPublished: true },
    include: {
      language: true,
      level: true,
      prerequisites: { include: { required: true } },
      classes: {
        where: { status: { in: ["PLANNED", "ACTIVE"] } },
        orderBy: { startDate: "asc" },
        include: { _count: { select: { enrollments: { where: { status: "ACTIVE" } }, sessions: true } }, term: { select: { nameFa: true, nameEn: true } } },
      },
    },
  });
  if (!course) return <StatePage locale={locale} kind="notFound" />;
  const related = await prisma.course.findMany({
    where: { isPublished: true, id: { not: course.id }, languageCode: course.languageCode, levelCode: course.levelCode },
    take: 3,
    include: { _count: { select: { classes: { where: { status: { in: ["PLANNED", "ACTIVE"] } } } } } },
  });
  const title = fa ? course.titleFa : course.titleEn;
  const summary = fa ? course.summaryFa : course.summaryEn;
  const registerHref = `${href(locale, "/register")}?next=${encodeURIComponent(href(locale, "/student/requests"))}&course=${encodeURIComponent(course.slug)}`;
  return (
    <>
      <CourseJsonLd locale={locale} course={{ name: title, description: summary, slug: course.slug }} />
      <PageHero
        eyebrow={`${t.courses.languageNames[course.languageCode as "en" | "tr"] ?? course.languageCode} · ${course.levelCode}`}
        title={title}
        lead={summary}
      >
        <div className="mt-4 flex flex-wrap gap-1.5">
          <span className="badge badge-orange">{t.courses.ageNames[course.ageGroup]}</span>
          <span className="badge" style={{ color: "var(--color-ivory)" }}>
            {t.courses.formatNames[course.format]}
          </span>
          <span className="badge" style={{ color: "var(--color-ivory)" }}>
            {t.courses.prerequisites}: {course.prerequisites.length ? course.prerequisites.map((p) => p.requiredCode).join("، ") : t.courses.noPrerequisites}
          </span>
        </div>
      </PageHero>
      <div className="mx-auto max-w-6xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.nav.courses, href: href(locale, "/courses") }, { label: title }]} />
        <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-8">
            <section className="card p-5 md:p-6">
              <h2 className="text-xl font-bold">{fa ? "دربارهٔ این دوره" : "About this course"}</h2>
              <p className="mt-3 leading-8">{summary}</p>
              <dl className="mt-5 grid gap-4 border-t pt-5 text-sm rule sm:grid-cols-2">
                <div>
                  <dt className="muted">{t.courses.sessions}</dt>
                  <dd className="text-lg font-bold">
                    {formatNumber(course.durationSessions, locale)} {t.courses.sessions}
                  </dd>
                </div>
                <div>
                  <dt className="muted">{t.courses.capacity}</dt>
                  <dd className="text-lg font-bold">{formatNumber(course.capacity, locale)}</dd>
                </div>
                <div>
                  <dt className="muted">{t.courses.tuition}</dt>
                  <dd className="text-lg font-bold">{course.tuitionRial === null ? t.courses.tuitionPending : formatMoney(course.tuitionRial, locale)}</dd>
                </div>
                <div>
                  <dt className="muted">{t.courses.prerequisites}</dt>
                  <dd className="text-lg font-bold" dir="ltr">
                    {course.prerequisites.length ? course.prerequisites.map((p) => p.requiredCode).join(", ") : t.courses.noPrerequisites}
                  </dd>
                </div>
              </dl>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-bold">{t.courses.activeClasses}</h2>
              {course.classes.length === 0 ? (
                <div className="card border-dashed p-6 text-sm muted">
                  {fa ? "در حال حاضر کلاس فعال یا در حال برنامه‌ریزی برای این دوره اعلام نشده است. برای اطلاع از زمان‌بندی بعدی با آموزشگاه تماس بگیرید یا درخواست مشاوره بفرستید." : "No active or planned class is announced for this course right now. Call the academy or send a consultation request to hear about the next schedule."}
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{fa ? "کد کلاس" : "Class code"}</th>
                        <th>{fa ? "ترم" : "Term"}</th>
                        <th>{fa ? "نوع" : "Type"}</th>
                        <th>{fa ? "شروع" : "Starts"}</th>
                        <th>{fa ? "ظرفیت" : "Capacity"}</th>
                        <th>{fa ? "جلسات" : "Sessions"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {course.classes.map((c) => (
                        <tr key={c.id}>
                          <td className="font-mono text-xs" dir="ltr">
                            {c.code}
                          </td>
                          <td>{fa ? c.term.nameFa : c.term.nameEn}</td>
                          <td>{t.courses.formatNames[c.mode]}</td>
                          <td>{formatDate(c.startDate, locale)}</td>
                          <td>
                            {formatNumber(c._count.enrollments, locale)} / {formatNumber(c.capacity, locale)}
                          </td>
                          <td>{formatNumber(c._count.sessions, locale)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {related.length > 0 && (
              <section>
                <h2 className="mb-3 text-xl font-bold">{t.courses.related}</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {related.map((r) => (
                    <CourseCard
                      key={r.id}
                      locale={locale}
                      course={{
                        id: r.id,
                        slug: r.slug,
                        languageCode: r.languageCode,
                        levelCode: r.levelCode,
                        ageGroup: r.ageGroup,
                        format: r.format,
                        titleFa: r.titleFa,
                        titleEn: r.titleEn,
                        summaryFa: r.summaryFa,
                        summaryEn: r.summaryEn,
                        durationSessions: r.durationSessions,
                        capacity: r.capacity,
                        tuitionRial: r.tuitionRial,
                        activeClasses: r._count.classes,
                      }}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="card-quiet h-fit space-y-3 p-5 lg:sticky lg:top-24">
            <h2 className="font-bold">{fa ? "ثبت‌نام در این دوره" : "Enrol in this course"}</h2>
            <p className="text-sm muted">
              {fa ? "ثبت‌نام نهایی پس از تأیید آموزشگاه انجام می‌شود. با حساب زبان‌آموز درخواست ثبت‌نام بفرستید یا برای مشاوره تماس بگیرید." : "Final enrolment happens after the academy confirms it. Send a registration request from your student account or call for advice."}
            </p>
            <a className="btn w-full" href={registerHref}>
              {t.courses.registerCta}
            </a>
            <a className="btn btn-outline w-full" href={`${href(locale, "/consultation")}?language=${course.languageCode}`}>
              {t.courses.consultCta}
            </a>
            <a className="btn btn-outline w-full" href={href(locale, "/placement")}>
              <Icon name="chart" className="size-4" />
              {t.home.placementCta}
            </a>
          </aside>
        </div>
        <CtaBand locale={locale} />
      </div>
    </>
  );
}

export async function FinderPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const courses = await loadPublicCourses();
  return (
    <>
      <PageHero eyebrow={t.finder.title} title={t.finder.title} lead={t.finder.lead} />
      <div className="mx-auto max-w-7xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.nav.finder }]} />
        <CourseFinder locale={locale} courses={courses} />
      </div>
    </>
  );
}

export { courseHref, formatDate };
