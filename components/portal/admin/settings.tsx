"use client";
import { useState } from "react";
import { adminLabel } from "@/content/copy";
import { errorMessage, useApi } from "@/lib/client/api";
import { Editor, choice, field, record, type Props, type Row } from "./Records";

const sections = {
  site: ["maintenance", "allowRegistration"],
  contact: ["phone", "email", "addressFa", "addressEn", "hoursFa", "hoursEn"],
  academic: [
    "passScore",
    "requirePrerequisite",
    "allowAdminException",
    "autoPublishResults",
    "certificateMinOverall",
    "autoCertificateOnCompletion",
  ],
  exam: ["defaultPassScore", "maxIntegrityEventsBeforeNote", "graceSecondsOnSubmit", "allowAnswerReviewAfterClose"],
  gamification: [
    "xpPerExamPass",
    "xpPerAssignment",
    "xpPerMissionBonus",
    "coinsPerLevelUp",
    "leaderboardEnabled",
    "leaderboardScope",
  ],
};

export function AdminSettings({ locale }: Props) {
  const q = useApi<Row>("admin/settings");
  const [saved, setSaved] = useState(false);
  const t = (key: string) => adminLabel(locale, key);
  if (q.error)
    return (
      <p role="alert">
        {errorMessage(q.error, locale)}{" "}
        <button type="button" className="link" onClick={q.reload}>
          {t("retry")}
        </button>
      </p>
    );
  if (!q.data || q.loading) return <p role="status">{t("loading")}</p>;
  const data = q.data;
  return (
    <div className="space-y-4">
      {saved && <p role="status">{t("saved")}</p>}
      {Object.entries(sections).map(([section, keys]) => {
        const row = record(data[section]);
        const fields = keys.map((key) =>
          key === "leaderboardScope"
            ? choice(key, "ACADEMY", "CLASS")
            : field(
                key,
                typeof row[key] === "boolean"
                  ? "checkbox"
                  : typeof row[key] === "number"
                    ? "number"
                    : key === "email"
                      ? "email"
                      : "text",
                section === "contact",
              ),
        );
        return (
          <details key={section} className="card p-5">
            <summary className="cursor-pointer font-bold">{t(section)}</summary>
            <div className="mt-5">
              <Editor
                locale={locale}
                data={data}
                row={row}
                command={{
                  label: "save",
                  path: "settings",
                  method: "put",
                  fields,
                  payload: (values) => ({
                    ...data,
                    [section]: { ...row, ...Object.fromEntries(keys.map((key) => [key, values[key] ?? null])) },
                  }),
                }}
                onSaved={() => {
                  setSaved(true);
                  q.reload();
                }}
              />
            </div>
          </details>
        );
      })}
    </div>
  );
}
