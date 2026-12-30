"use client";
import { useApi } from "@/lib/client/api";
import { adminLabel } from "@/content/copy";
import type { Locale } from "@/content/levels";
import { Panel, Query, type Rec } from "../ui";

export function StudentRecord({ id, locale }: { id: string; locale: Locale }) {
  const q = useApi<Rec>("teacher/students/" + id);
  const t = (key: string) => adminLabel(locale, key);
  return (
    <Query locale={locale} q={q}>
      {({ student, classes }) => (
        <>
          <h1 className="display mb-5 text-2xl">
            {student.firstName} {student.lastName}
          </h1>
          <Panel title={t("classes")}>
            {classes.map((c: Rec) => (
              <p key={c.id}>
                {c.code} · {locale === "fa" ? c.course.titleFa : c.course.titleEn}
              </p>
            ))}
          </Panel>
          {["reportCards", "attempts", "submissions"].map((key) => (
            <Panel key={key} title={t(key)}>
              {!student[key].length && <p className="muted">{t("empty")}</p>}
              {student[key].map((r: Rec) => (
                <div key={r.id} className="flex justify-between gap-3 border-b py-3 last:border-0">
                  <span>{r.exam?.title ?? r.assignment?.title ?? (locale === "fa" ? r.termLabelFa : r.termLabelEn)}</span>
                  <bdi>
                    {(r.overall ?? r.score ?? r.grade)?.toLocaleString(locale) ?? "—"} /{" "}
                    {(r.assignment?.maxScore ?? r.maxScore ?? 100).toLocaleString(locale)}
                  </bdi>
                </div>
              ))}
            </Panel>
          ))}
        </>
      )}
    </Query>
  );
}
