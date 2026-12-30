import type { Locale } from "@/content/levels";
import { SITE } from "@/lib/content/site";
import { prisma } from "@/lib/db";
import { formatDate, formatNumber } from "@/lib/format";
import { ARTICLES, getArticle } from "@/lib/content/editorial";
import { href } from "@/components/site/paths";
import { Breadcrumbs, CtaBand, PageHero } from "./bits";
import { PhoneActions } from "./forms";
import { StatePage } from "./pages-core";
import { Icon } from "@/components/ui/kit";

/* ---------- Teachers ---------- */

export function TeachersPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  // No teacher profile has been confirmed for public display by the academy yet.
  // Demonstration accounts in the seed are explicitly labelled as not real teachers, so nothing is fabricated here.
  return (
    <>
      <PageHero
        eyebrow={t.nav.teachers}
        title={fa ? "مدرسان فراست‌پژوه" : "Ferasat Pajouh teachers"}
        lead={fa ? "پروندهٔ مدرسان تنها پس از تأیید آموزشگاه منتشر می‌شود." : "Teacher profiles are published only after the academy confirms them."}
      />
      <div className="mx-auto max-w-4xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.nav.teachers }]} />
        <div className="card border-dashed p-8 text-center">
          <div className="arch mx-auto grid size-16 place-items-center rounded-full border border-orange/40 text-orange">
            <Icon name="users" className="size-7" />
          </div>
          <p className="mx-auto mt-4 max-w-xl muted">{t.teachers.empty}</p>
          <div className="mt-5 flex justify-center">
            <PhoneActions locale={locale} />
          </div>
        </div>
        <CtaBand locale={locale} />
      </div>
    </>
  );
}

export function TeacherDetailPage({ locale }: { locale: Locale }) {
  return <StatePage locale={locale} kind="notFound" />;
}

/* ---------- Articles ---------- */

export function ArticlesPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  return (
    <>
      <PageHero
        eyebrow={t.nav.articles}
        title={fa ? "مقالات یادگیری زبان" : "Language learning articles"}
        lead={fa ? "راهنماهای کوتاه و کاربردی دربارهٔ انتخاب زبان، تمرین مهارت‌ها و مطالعهٔ مؤثر." : "Short, practical guides on choosing a language, practising skills and studying effectively."}
      />
      <div className="mx-auto max-w-5xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.nav.articles }]} />
        <div className="grid gap-4 md:grid-cols-2">
          {ARTICLES.map((a) => (
            <article key={a.slug} className="card flex flex-col p-5">
              <div className="flex flex-wrap items-center gap-2 text-xs muted">
                <span className="badge badge-orange">{fa ? a.categoryFa : a.categoryEn}</span>
                <time dateTime={a.date}>{formatDate(a.date, locale)}</time>
                <span>
                  · {formatNumber(a.minutes, locale)} {t.common.minutes}
                </span>
              </div>
              <h2 className="mt-2 text-xl font-bold leading-8">
                <a className="hover:text-orange" href={href(locale, `/articles/${a.slug}`)}>
                  {fa ? a.titleFa : a.titleEn}
                </a>
              </h2>
              <p className="mt-2 grow text-sm leading-7 muted">{fa ? a.excerptFa : a.excerptEn}</p>
              <a className="link mt-4 inline-flex items-center gap-1.5 text-sm font-semibold" href={href(locale, `/articles/${a.slug}`)}>
                {fa ? "خواندن مقاله" : "Read article"}
                <Icon name="arrow" className="size-4 rtl:rotate-180" />
              </a>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}

export function ArticlePage({ locale, slug }: { locale: Locale; slug: string }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  const article = getArticle(slug);
  if (!article) return <StatePage locale={locale} kind="notFound" />;
  const body = fa ? article.bodyFa : article.bodyEn;
  const others = ARTICLES.filter((a) => a.slug !== article.slug).slice(0, 3);
  return (
    <>
      <PageHero eyebrow={fa ? article.categoryFa : article.categoryEn} title={fa ? article.titleFa : article.titleEn} lead={fa ? article.excerptFa : article.excerptEn} />
      <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.nav.articles, href: href(locale, "/articles") }, { label: fa ? article.titleFa : article.titleEn }]} />
        <div className="mb-6 flex flex-wrap items-center gap-3 text-sm muted">
          <time dateTime={article.date}>{formatDate(article.date, locale)}</time>
          <span>
            · {formatNumber(article.minutes, locale)} {t.common.minutes}
          </span>
        </div>
        <article className="card space-y-5 p-6 text-[1.05rem] leading-9 md:p-8">
          {body.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </article>
        <p className="mt-4 text-xs muted">
          {fa ? "این مطلب سرمقالهٔ آموزشی پلتفرم است و ادعایی دربارهٔ آموزشگاه یا زبان‌آموزان ندارد." : "This is an editorial learning article and makes no claims about the academy or its learners."}
        </p>
        {others.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 text-lg font-bold">{fa ? "مقالات دیگر" : "More articles"}</h2>
            <ul className="space-y-2">
              {others.map((a) => (
                <li key={a.slug}>
                  <a className="link" href={href(locale, `/articles/${a.slug}`)}>
                    {fa ? a.titleFa : a.titleEn}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
        <CtaBand locale={locale} />
      </div>
    </>
  );
}

/* ---------- News (real published announcements only) ---------- */

export async function NewsPage({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  const announcements = await prisma.announcement.findMany({
    where: { isPublished: true, audience: "ALL", OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }] },
    orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
    take: 30,
  });
  return (
    <>
      <PageHero
        eyebrow={t.nav.news}
        title={fa ? "اخبار و اطلاعیه‌ها" : "News and announcements"}
        lead={fa ? "اطلاعیه‌های عمومی منتشرشده از سوی آموزشگاه. موردی که تأیید نشده باشد اینجا نمایش داده نمی‌شود." : "Public notices published by the academy. Nothing unconfirmed appears here."}
      />
      <div className="mx-auto max-w-4xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.nav.news }]} />
        {announcements.length === 0 ? (
          <div className="card border-dashed p-8 text-center muted">{t.news.empty}</div>
        ) : (
          <div className="space-y-4">
            {announcements.map((a) => (
              <article key={a.id} className="card p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs muted">
                  {a.pinned && <span className="badge badge-orange">{fa ? "سنجاق‌شده" : "Pinned"}</span>}
                  <time dateTime={(a.publishedAt ?? a.createdAt).toISOString()}>{formatDate(a.publishedAt ?? a.createdAt, locale)}</time>
                </div>
                <h2 className="mt-2 text-xl font-bold">
                  <a className="hover:text-orange" href={href(locale, `/news/${a.id}`)}>
                    {fa ? a.titleFa : a.titleEn}
                  </a>
                </h2>
                <p className="mt-2 line-clamp-3 text-sm leading-7 muted">{fa ? a.bodyFa : a.bodyEn}</p>
                <a className="link mt-3 inline-block text-sm font-semibold" href={href(locale, `/news/${a.id}`)}>
                  {fa ? "مشاهدهٔ اطلاعیه" : "Read notice"}
                </a>
              </article>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export async function NewsDetailPage({ locale, id }: { locale: Locale; id: string }) {
  const t = SITE[locale];
  const fa = locale === "fa";
  const a = await prisma.announcement.findFirst({
    where: { id, isPublished: true, audience: "ALL", OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }] },
  });
  if (!a) return <StatePage locale={locale} kind="notFound" />;
  return (
    <>
      <PageHero eyebrow={t.nav.news} title={fa ? a.titleFa : a.titleEn} />
      <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
        <Breadcrumbs locale={locale} items={[{ label: t.nav.news, href: href(locale, "/news") }, { label: fa ? a.titleFa : a.titleEn }]} />
        <p className="mb-4 text-sm muted">
          <time dateTime={(a.publishedAt ?? a.createdAt).toISOString()}>{formatDate(a.publishedAt ?? a.createdAt, locale)}</time>
        </p>
        <article className="card space-y-4 p-6 text-[1.05rem] leading-9">
          {(fa ? a.bodyFa : a.bodyEn).split(/\n+/).filter(Boolean).map((p) => (
            <p key={p}>{p}</p>
          ))}
        </article>
        <div className="mt-6">
          <a className="link" href={href(locale, "/news")}>
            {fa ? "بازگشت به اخبار" : "Back to news"}
          </a>
        </div>
      </div>
    </>
  );
}
