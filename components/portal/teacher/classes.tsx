"use client";

import type { Locale } from "@/content/levels";
import { useApi } from "@/lib/client/api";
import { Empty, Icon, StatusBadge } from "@/components/ui/kit";
import { portalHref } from "@/components/site/paths";
import { Query, dateText, type Rec } from "../ui";

export function TeacherClasses({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("teacher/classes");

  return (
    <Query q={q} locale={locale}>
      {(d) => (
        <div>
          {d.classes?.length === 0 ? (
            <Empty icon="book">{T("هیچ کلاسی برای تدریس ندارید.", "You are not teaching any classes.")}</Empty>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
              {d.classes.map((c: Rec) => (
                <article key={c.id} className="card p-4 md:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="eyebrow">{c.course?.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی استانبولی", "Istanbul Turkish")} · {c.course?.levelCode}</p>
                      <h3 className="text-lg font-bold">{locale === "fa" ? c.course?.titleFa : c.course?.titleEn}</h3>
                      <p className="text-xs muted">{c.code} · {locale === "fa" ? c.term?.nameFa : c.term?.nameEn} · {c.format}</p>
                    </div>
                    <StatusBadge status={c.status} locale={locale} />
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-xs muted">{T("مدرس", "Teacher")}</dt>
                      <dd className="font-semibold">{c.teacher?.firstName} {c.teacher?.lastName}</dd>
                    </div>
                    <div>
                      <dt className="text-xs muted">{T("کلاس/اتاق", "Classroom")}</dt>
                      <dd>{c.classroom?.name ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs muted">{T("تاریخ‌ها", "Dates")}</dt>
                      <dd>{dateText(c.startDate, locale)} — {dateText(c.endDate, locale)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs muted">{T("دانش‌آموزان فعال", "Active students")}</dt>
                      <dd className="font-semibold" dir="ltr">{c._count?.enrollments ?? 0}</dd>
                    </div>
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <a className="btn btn-sm" href={portalHref(locale, "TEACHER", `classes/${c.id}`)}>
                      <Icon name="book" className="size-4" />
                      {T("جزئیات کلاس", "Class details")}
                    </a>
                    <a className="btn btn-sm btn-outline" href={portalHref(locale, "TEACHER", `classes/${c.id}/students`)}>
                      <Icon name="users" className="size-4" />
                      {T("دانش‌آموزان", "Students")}
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </Query>
  );
}
