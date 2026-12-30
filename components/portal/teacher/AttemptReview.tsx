"use client";
import { useState } from "react";
import { apiPost, useApi, errorMessage } from "@/lib/client/api";
import { portalHref } from "@/components/site/paths";
import { adminLabel } from "@/content/copy";
import type { Locale } from "@/content/levels";

type Item = {
  questionId: string;
  prompt: string;
  type: string;
  points: number;
  answer: unknown;
  manualScore: number | null;
  autoScore: number | null;
  feedback: string | null;
};
type View = {
  attempt: { status: string; student: { firstName: string; lastName: string }; exam: { id: string; title: string } };
  items: Item[];
};

export function AttemptReview({ locale, id }: { locale: Locale; id: string }) {
  const q = useApi<View>("teacher/attempts/" + id);
  const t = (key: string) => adminLabel(locale, key);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  if (q.error)
    return (
      <p role="alert">
        {errorMessage(q.error, locale)}{" "}
        <button type="button" onClick={q.reload}>
          {t("retry")}
        </button>
      </p>
    );
  if (!q.data) return <p role="status">{t("loading")}</p>;
  const { attempt, items } = q.data;
  return (
    <section className="space-y-5">
      <a className="link" href={portalHref(locale, "TEACHER", "exams/" + attempt.exam.id)}>
        {attempt.exam.title}
      </a>
      <h1 className="text-xl font-bold">
        {attempt.student.firstName} {attempt.student.lastName}
      </h1>
      <p role="status">{message}</p>
      {items.map((item) => {
        const response = item.answer;
        const fields = response && typeof response === "object" ? (response as Record<string, unknown>) : {};
        const text =
          typeof response === "string"
            ? response
            : Array.isArray(response)
              ? response.join(", ")
              : (fields.text ??
                Object.entries(fields)
                  .filter(([k]) => k !== "fileId")
                  .map(([k, v]) => k + " → " + String(v))
                  .join(", "));
        return (
          <article className="card space-y-3 p-5" key={item.questionId}>
            <h2 dir="auto" className="font-bold">
              {item.prompt}
            </h2>
            <p dir="auto" className="whitespace-pre-wrap">
              {String(text || "—")}
            </p>
            {item.type === "SPEAKING" && typeof fields.fileId === "string" && (
              /* biome-ignore lint/a11y/useMediaCaption: uploaded speaking recording has no caption source */
              <audio controls className="max-w-full" src={"/api/files/" + encodeURIComponent(fields.fileId)} />
            )}
            {attempt.status !== "IN_PROGRESS" && ["ESSAY", "SHORT_ANSWER", "SPEAKING"].includes(item.type) ? (
              <form
                className="grid gap-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  setBusy(true);
                  setMessage("");
                  try {
                    await apiPost("teacher/attempts/" + id + "/grade", {
                      questionId: item.questionId,
                      score: Number(fd.get("score")),
                      feedback: fd.get("feedback"),
                    });
                    setMessage(t("saved"));
                    q.reload();
                  } catch (error) {
                    setMessage(errorMessage(error, locale));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label>
                  {t("score")} / {item.points}
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={item.points}
                    name="score"
                    required
                    defaultValue={item.manualScore ?? ""}
                  />
                </label>
                <label>
                  {t("feedback")}
                  <textarea className="textarea" name="feedback" defaultValue={item.feedback ?? ""} />
                </label>
                <button type="submit" disabled={busy} className="btn justify-self-start">
                  {t("save")}
                </button>
              </form>
            ) : (
              <p>
                {item.autoScore ?? "—"} / {item.points}
              </p>
            )}
          </article>
        );
      })}
    </section>
  );
}
