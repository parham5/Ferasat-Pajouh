"use client";
import {MediaInput} from "../MediaInput";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiGet, apiPost, apiPut, errorMessage, useApi } from "@/lib/client/api";
import { Empty, Icon, Notice, Spinner, StatusBadge } from "@/components/ui/kit";
import { portalHref } from "@/components/site/paths";
import { FlashBar, Panel, Pill, Query, dateText, numText, useAct, type Rec } from "../ui";

const go = (url: string) => {
  window.location.href = url;
};

/* ============================== Exams list ============================== */

export function StudentExams({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/exams");
  const act = useAct();

  const start = async (examId: string) => {
    const res = await act.run(() => apiPost<{ attempt: { id: string } }>(`student/exams/${examId}/start`));
    if (res?.attempt?.id) go(portalHref(locale, "STUDENT", `exams/attempt/${res.attempt.id}`));
  };

  return (
    <Query q={q} locale={locale}>
      {(d) => (
        <div>
          <FlashBar act={act} locale={locale} />
          {d.exams?.length ? (
            <div className="space-y-4">
              {d.exams.map((ex: Rec) => {
                const stateTone = ex.state === "OPEN" ? "ok" : ex.state === "UPCOMING" ? "warn" : "default";
                const stateLabel = ex.state === "OPEN" ? T("باز", "Open") : ex.state === "UPCOMING" ? T("به‌زودی", "Upcoming") : T("بسته", "Closed");
                const percent = ex.bestPercent !== null && ex.bestPercent !== undefined ? Math.round(ex.bestPercent) : null;
                return (
                  <article key={ex.id} className="card p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="eyebrow">{ex.kind} · {ex.mode} · {ex.languageCode === "en" ? T("انگلیسی", "English") : T("ترکی استانبولی", "Turkish")} · {ex.levelCode}</p>
                        <h3 className="text-lg font-bold">{ex.title}</h3>
                        {ex.description && <p className="mt-1 text-sm muted">{ex.description}</p>}
                        <p className="mt-2 text-xs muted">
                          {T("مدت: ", "Duration: ")}{numText(ex.durationMinutes, locale)} {T("دقیقه", "min")} · {T("تعداد سؤال: ", "Questions: ")}{numText(ex.questionCount, locale)} · {T("حد قبولی: ", "Pass mark: ")}{ex.passScore !== null && ex.passScore !== undefined ? `${numText(ex.passScore, locale)}٪` : "—"}
                          {ex.class ? ` · ${T("کلاس: ", "Class: ")}${ex.class.code}` : ` · ${T("آزمون سراسری تعیین سطح", "Academy placement exam")}`}
                        </p>
                        <p className="mt-1 text-xs muted">
                          {T("از ", "From ")}{ex.availableFrom ? dateText(ex.availableFrom, locale, true) : "—"} {T("تا ", "to ")}{ex.availableUntil ? dateText(ex.availableUntil, locale, true) : "—"} · {T("تلاش‌ها: ", "Attempts: ")}{numText(ex.attemptsUsed, locale)} / {numText(ex.maxAttempts, locale)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <Pill tone={stateTone}>{stateLabel}</Pill>
                        {percent !== null && (
                          <p className="text-sm">{T("بهترین نتیجه: ", "Best: ")}<b>{numText(percent, locale)}٪</b></p>
                        )}
                        {ex.inProgressAttemptId ? (
                          <a className="btn btn-sm" href={portalHref(locale, "STUDENT", `exams/attempt/${ex.inProgressAttemptId}`)}>
                            <Icon name="play" className="size-4" />
                            {T("ادامهٔ آزمون", "Resume exam")}
                          </a>
                        ) : ex.canStart ? (
                          <button type="button" className="btn btn-sm" disabled={act.busy} onClick={() => start(ex.id)}>
                            <Icon name="play" className="size-4" />
                            {T("شروع آزمون", "Start exam")}
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {ex.attempts?.length > 0 && (
                      <div className="mt-3 border-t pt-3" style={{ borderColor: "var(--line)" }}>
                        <p className="mb-1 text-xs font-semibold muted">{T("تلاش‌های من", "My attempts")}</p>
                        <ul className="flex flex-wrap gap-2 text-xs">
                          {ex.attempts.map((a: Rec) => (
                            <li key={a.id}>
                              <a href={portalHref(locale, "STUDENT", `exams/attempt/${a.id}`)} className="card-quiet inline-flex items-center gap-2 px-2.5 py-1.5 hover:border-[var(--color-orange)]">
                                <span>{T("تلاش ", "Attempt ")}{numText(a.attemptNumber, locale)}</span>
                                <StatusBadge status={a.status} locale={locale} />
                                {a.score !== null && a.score !== undefined && <span className="font-bold">{numText(a.score, locale)} / {numText(a.maxScore, locale)}</span>}
                                {a.manualPending && <span className="muted">{T("در انتظار نمره‌دهی", "Awaiting grading")}</span>}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <Empty icon="exam">{T("آزمونی برای کلاس‌ها یا تعیین سطح شما منتشر نشده است.", "No exams have been published for your classes or placement yet.")}</Empty>
          )}
        </div>
      )}
    </Query>
  );
}

/* ============================== Helpers ============================== */

function choicesOf(options: unknown): string[] {
  if (Array.isArray(options)) return options.map((v) => String(v));
  if (options && typeof options === "object" && Array.isArray((options as { choices?: unknown[] }).choices)) return (options as { choices: unknown[] }).choices.map((v) => String(v));
  return [];
}

function trueFalseLabel(value: string, locale: Locale): string {
  const v = value.toLowerCase();
  if (v === "true") return locale === "fa" ? "درست" : "True";
  if (v === "false") return locale === "fa" ? "نادرست" : "False";
  return value;
}

function formatAnswer(question: Rec | undefined, value: unknown, locale: Locale): string {
  if (value === null || value === undefined || value === "") return locale === "fa" ? "— (بی‌پاسخ)" : "— (no answer)";
  const type = question?.type ?? "";
  if (type === "TRUE_FALSE") return trueFalseLabel(String(value), locale);
  if (type === "MULTI") return Array.isArray(value) ? value.join("، ") : String(value);
  if (type === "MATCHING" && value && typeof value === "object") {
    const opts = (question?.options ?? {}) as { left?: { id: string; text: string }[]; right?: { id: string; text: string }[] };
    const map = value as Record<string, string>;
    const left = new Map((opts.left ?? []).map((l) => [l.id, l.text]));
    const right = new Map((opts.right ?? []).map((r) => [r.id, r.text]));
    return Object.entries(map).map(([l, r]) => `${left.get(l) ?? l} ← ${right.get(r) ?? r}`).join(" | ");
  }
  return String(value);
}

/* ============================== Attempt runner ============================== */

export function StudentAttemptRunner({ locale, attemptId }: { locale: Locale; attemptId: string }) {
  const T = useCallback((fa: string, en: string) => (locale === "fa" ? fa : en), [locale]);
  const [view, setView] = useState<Rec | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [questions, setQuestions] = useState<Rec[]>([]);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [saveState, setSaveState] = useState<Record<string, "saving" | "saved" | "error">>({});
  const [index, setIndex] = useState(0);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [remaining, setRemaining] = useState<number>(0);
  const [now, setNow] = useState(() => Date.now());
  const [submitting, setSubmitting] = useState(false);
  const act = useAct();
  const submittedRef = useRef(false);
  const indexRef = useRef(0);
  indexRef.current = index;

  const load = useCallback(async () => {
    try {
      const data = await apiGet<Rec>(`student/attempts/${attemptId}`);
      setView(data);
      setQuestions(data.questions ?? []);
      const map: Record<string, unknown> = {};
      const flagMap: Record<string, boolean> = {};
      for (const a of data.answers ?? []) {
        if (a.answer !== null && a.answer !== undefined) map[a.questionId] = a.answer;
        if (a.flagged) flagMap[a.questionId] = true;
      }
      setAnswers(map);
      setFlags(flagMap);
      if (data.attempt?.status === "IN_PROGRESS") {
        submittedRef.current = false;
        setDeadline(Date.now() + (data.remainingSeconds ?? 0) * 1000);
        setRemaining(data.remainingSeconds ?? 0);
      } else {
        setDeadline(null);
      }
      setLoadError(null);
    } catch (err) {
      setLoadError(err);
    }
  }, [attemptId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Tick the countdown only while an attempt is running.
  const running = view?.attempt?.status === "IN_PROGRESS";
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if(deadline!==null)setNow(Date.now());
  }, [deadline]);

  useEffect(() => {
    if (!running || deadline === null) return;
    setRemaining(Math.max(0, Math.ceil((deadline - now) / 1000)));
  }, [now, deadline, running]);

  const queued = useRef(new Map<string,Promise<void>>());
  const failed = useRef(new Set<string>());
  const save = useCallback(
    async (questionId: string, answer: unknown, flagged: boolean) => {
      const last=queued.current.get(questionId);
      const task=(async()=>{
      await last;
      setSaveState((s) => ({ ...s, [questionId]: "saving" }));
      try {
        const res = await apiPut<Rec>(`student/attempts/${attemptId}/answer`, { questionId, answer, flagged });
        failed.current.delete(questionId);
        setSaveState((s) => ({ ...s, [questionId]: "saved" }));
        if (res?.nextQuestion) {
          const nq = res.nextQuestion as Rec;
          setQuestions((prev) => (prev.some((p) => p.id === nq.id) ? prev : [...prev, nq]));
        }
        if (res?.remainingSeconds !== undefined) {
          setDeadline(Date.now() + res.remainingSeconds * 1000);
        }
      } catch {
        failed.current.add(questionId);
        setSaveState((s) => ({ ...s, [questionId]: "error" }));
      }
      })();
      queued.current.set(questionId,task);
      await task;
    },
    [attemptId],
  );

  const setAnswer = (q: Rec, value: unknown) => {
    setAnswers((prev) => ({ ...prev, [q.id]: value }));
    void save(q.id, value, Boolean(flags[q.id]));
  };

  const toggleFlag = (q: Rec) => {
    const next = !flags[q.id];
    setFlags((prev) => ({ ...prev, [q.id]: next }));
    void save(q.id, answers[q.id] ?? null, next);
  };

  const submit = useCallback(
    async (auto = false) => {
      if (submittedRef.current) return;
      const unanswered = questions.filter((q) => {
        const a = answers[q.id];
        return a === undefined || a === null || a === "" || (Array.isArray(a) && a.length === 0);
      }).length;
      if (!auto) {
        const msg = unanswered > 0 ? T(`${unanswered} سؤال بی‌پاسخ است. آیا آزمون را تحویل می‌دهید؟`, `${unanswered} question(s) are unanswered. Submit the exam?`) : T("آزمون را تحویل می‌دهید؟ پس از تحویل امکان تغییر پاسخ نیست.", "Submit the exam? Answers cannot be changed afterwards.");
        if (!window.confirm(msg)) return;
      }
      submittedRef.current = true;
      setSubmitting(true);
      try {
        if (!auto) {
          await Promise.all(queued.current.values());
          for (const id of [...failed.current]) await save(id,answers[id],Boolean(flags[id]));
          if (failed.current.size) {submittedRef.current=false;return}
        }
        await apiPost(`student/attempts/${attemptId}/submit`);
        setDeadline(null);
        await load();
      } catch (err) {
        act.setError(err);
        submittedRef.current = false;
        await load().catch(() => null);
      } finally {
        setSubmitting(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attemptId, questions, answers, T, load, act.setError, flags, save],
  );

  // Auto submit when the countdown reaches zero.
  useEffect(() => {
    if (running && deadline !== null && remaining <= 0 && view && !submitting) {
      void submit(true);
    }
  }, [remaining, running, deadline, view, submitting, submit]);

  // Integrity signal: record when the student leaves the exam tab.
  useEffect(() => {
    if (!running) return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && !submittedRef.current) {
        void apiPost(`student/attempts/${attemptId}/integrity`, { type: "TAB_HIDDEN" }).catch(() => null);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [running, attemptId]);

  if (loadError) {
    return (
      <div className="card p-4 text-sm" role="alert">
        {errorMessage(loadError, locale)}{" "}
        <button type="button" className="link" onClick={() => void load()}>{T("تلاش دوباره", "Retry")}</button>
      </div>
    );
  }
  if (!view) {
    return <div className="flex min-h-48 items-center justify-center"><Spinner label={T("بارگذاری آزمون…", "Loading exam…")} /></div>;
  }

  const backToExams = (
    <a href={portalHref(locale, "STUDENT", "exams")} className="link mb-4 inline-flex items-center gap-1 text-sm">
      <Icon name="arrowLeft" className="size-4 rotate-180 rtl:rotate-0" />
      {T("بازگشت به آزمون‌ها", "Back to exams")}
    </a>
  );

  /* ---------- Finished / results view ---------- */
  if (!running) {
    const a = view.attempt;
    const ex = view.exam;
    const visible = Boolean(a.resultsPublished);
    const percent = visible && a.maxScore ? Math.round(((a.score ?? 0) / a.maxScore) * 100) : null;
    const passed = visible && ex.passScore !== null && ex.passScore !== undefined && percent !== null ? percent >= ex.passScore : null;
    return (
      <div>
        {backToExams}
        <div className="card mb-5 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow">{T("آزمون", "Exam")} · {ex.kind} · {ex.levelCode}</p>
              <h2 className="display text-2xl">{ex.title}</h2>
              <p className="mt-1 text-sm muted">{T("تلاش ", "Attempt ")}{numText(a.attemptNumber, locale)} · {T("شروع ", "Started ")}{dateText(a.startedAt, locale, true)} · {T("تحویل ", "Submitted ")}{dateText(a.submittedAt, locale, true)}</p>
            </div>
            <StatusBadge status={a.status} locale={locale} />
          </div>
          {visible ? (
            <div className="mt-4">
              <p className="display text-4xl">{numText(a.score, locale)}<span className="text-lg muted"> / {numText(a.maxScore, locale)}</span></p>
              <p className="mt-1 text-sm">
                {percent !== null && <span>{T("درصد: ", "Percent: ")}<b>{numText(percent, locale)}٪</b></span>}
                {passed !== null && (
                  <span className="ms-3">
                    {passed ? <Pill tone="ok">{T("قبول", "Passed")}</Pill> : <Pill tone="bad">{T("نیاز به تلاش بیشتر", "Not passed")}</Pill>}
                  </span>
                )}
              </p>
              {a.feedback && <p className="mt-2 whitespace-pre-line text-sm">{T("بازخورد: ", "Feedback: ")}{a.feedback}</p>}
            </div>
          ) : (
            <Notice tone="info">
              {a.manualPending
                ? T("پاسخ‌های تشریحی شما در انتظار نمره‌دهی مدرس است؛ نتیجه پس از تکمیل نمره‌دهی منتشر می‌شود.", "Your written answers await teacher grading; results will be published once grading is complete.")
                : T("نتیجهٔ این آزمون هنوز منتشر نشده است و پس از پایان مهلت یا انتشار توسط مدرس نمایش داده می‌شود.", "Results for this exam are not published yet and will appear after the exam closes or when the teacher publishes them.")}
            </Notice>
          )}
          {Array.isArray(a.integrityEvents) && a.integrityEvents.length > 0 && (
            <p className="mt-3 text-xs" style={{ color: "var(--warn)" }}>{T("رویدادهای یکپارچگی ثبت‌شده: ", "Recorded integrity events: ")}{numText(a.integrityEvents.length, locale)}</p>
          )}
        </div>

        {visible && (
          <Panel title={T("بازبینی پاسخ‌ها", "Answer review")} pad={false}>
            <div className="divide-y" style={{ borderColor: "var(--line)" }}>
              {(view.questions ?? []).map((q: Rec, i: number) => {
                const mine = (view.answers ?? []).find((x: Rec) => x.questionId === q.id);
                const review = (view.answerReview ?? []).find((x: Rec) => x.questionId === q.id);
                return (
                  <div key={q.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-semibold"><span className="muted me-1">{numText(i + 1, locale)}.</span>{locale === "fa" && q.promptFa ? q.promptFa : q.prompt}</p>
                      <Pill>{T("امتیاز ", "Score ")}{numText(mine?.autoScore ?? mine?.manualScore ?? 0, locale)} / {numText(q.points, locale)}</Pill>
                    </div>
                    {/* biome-ignore lint/a11y/useMediaCaption: listening question has a text transcript shown alongside */}
                    {q.audioUrl && <audio controls src={q.audioUrl} className="mt-2 w-full" />}
                    <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                      <div className="card-quiet p-2.5"><span className="block text-xs muted">{T("پاسخ شما", "Your answer")}</span>{formatAnswer(q, mine?.answer, locale)}</div>
                      <div className="card-quiet p-2.5"><span className="block text-xs muted">{T("پاسخ درست", "Correct answer")}</span>{review ? formatAnswer(q, review.correctAnswer, locale) : "—"}</div>
                    </div>
                    {review?.explanation && <p className="mt-2 text-sm muted">{T("توضیح: ", "Explanation: ")}{review.explanation}</p>}
                    {mine?.feedback && <p className="mt-1 text-sm">{T("بازخورد مدرس: ", "Teacher feedback: ")}{mine.feedback}</p>}
                  </div>
                );
              })}
            </div>
          </Panel>
        )}

        {a.status !== "IN_PROGRESS" && (
          <Panel title={T("درخواست بازبینی نمره", "Request a grade review")} lead={T("اگر به نمره یا پاسخ‌های خود معترض هستید، دلیل را بنویسید تا مدرس بررسی کند.", "If you disagree with your score or feedback, explain why so the teacher can review it.")}>
            <GradeReviewForm locale={locale} attemptId={attemptId} />
          </Panel>
        )}
      </div>
    );
  }

  /* ---------- In-progress exam UI ---------- */
  const q = questions[index];
  const answeredCount = questions.filter((x) => {
    const a = answers[x.id];
    return !(a === undefined || a === null || a === "" || (Array.isArray(a) && a.length === 0));
  }).length;
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const timeText = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  const value = answers[q?.id ?? ""];

  const onTextCommit = () => {
    if (!q) return;
    void save(q.id, answers[q.id] ?? "", Boolean(flags[q.id]));
  };

  return (
    <div>
      {backToExams}
      <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">{view.exam.title}</h2>
          <p className="text-xs muted">{T("پاسخ‌ها به‌صورت خودکار ذخیره می‌شوند.", "Answers are saved automatically.")} · {T("پاسخ‌داده‌شده: ", "Answered: ")}{numText(answeredCount, locale)} / {numText(questions.length, locale)}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-2 rounded border px-3 py-1.5 font-bold tabular-nums ${remaining <= 60 ? "border-[var(--bad)] text-[var(--bad)]" : ""}`} role="timer" aria-live="off" aria-label={T("زمان باقی‌مانده", "Time remaining")} dir="ltr">
            <Icon name="clock" className="size-4" />
            {timeText}
          </div>
          <button type="button" className="btn btn-sm" disabled={submitting} onClick={() => void submit(false)}>
            <Icon name="check" className="size-4" />
            {submitting ? T("در حال تحویل…", "Submitting…") : T("تحویل آزمون", "Submit exam")}
          </button>
        </div>
      </div>

      <FlashBar act={act} locale={locale} />



      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="card p-4">
          {!q ? (
            <Empty icon="exam">{T("سؤالی در این آزمون وجود ندارد.", "No questions in this exam.")}</Empty>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs muted">{T("سؤال ", "Question ")}{numText(index + 1, locale)} {T("از ", "of ")}{numText(questions.length, locale)} · {q.type} · {q.skill} · {T("امتیاز ", "points ")}{numText(q.points, locale)}</span>
                <button type="button" className={`btn btn-sm ${flags[q.id] ? "btn-dark" : "btn-outline"}`} onClick={() => toggleFlag(q)} aria-pressed={Boolean(flags[q.id])}>
                  <Icon name="flag" className="size-4" />
                  {flags[q.id] ? T("نشان‌شده برای مرور", "Flagged for review") : T("نشان‌گذاری برای مرور", "Flag for review")}
                </button>
              </div>
              <p className="whitespace-pre-line text-base font-semibold leading-8" dir="auto">{locale === "fa" && q.promptFa ? q.promptFa : q.prompt}</p>
              {q.audioText && <p className="mt-1 text-sm muted" dir="auto">{T("متن فایل صوتی: ", "Audio text: ")}{q.audioText}</p>}
              {/* biome-ignore lint/a11y/useMediaCaption: listening question has a text transcript shown alongside */}
              {q.audioUrl && <audio controls src={q.audioUrl} className="mt-3 w-full" />}

              <div className="mt-4">
                <QuestionInput q={q} value={value} locale={locale} onChange={(v) => setAnswer(q, v)} onCommit={onTextCommit} disabled={submitting} />
              </div>

              <div className="mt-2 h-5 text-xs" aria-live="polite">
                {saveState[q.id] === "saving" && <span className="muted">{T("در حال ذخیره…", "Saving…")}</span>}
                {saveState[q.id] === "saved" && <span style={{ color: "var(--ok)" }}>{T("ذخیره شد", "Saved")}</span>}
                {saveState[q.id] === "error" && <span style={{ color: "var(--bad)" }}>{T("ذخیره نشد؛ دوباره تلاش کنید.", "Not saved; try again.")}</span>}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-4" style={{ borderColor: "var(--line)" }}>
                <button type="button" className="btn btn-outline" disabled={index === 0} onClick={() => setIndex((i) => Math.max(0, i - 1))}>
                  <Icon name="arrowLeft" className="size-4 rtl:rotate-180" />
                  {T("سؤال قبلی", "Previous")}
                </button>
                {index < questions.length - 1 ? (
                  <button type="button" className="btn" onClick={() => { onTextCommit(); setIndex((i) => Math.min(questions.length - 1, i + 1)); }}>
                    {T("سؤال بعدی", "Next")}
                    <Icon name="arrow" className="size-4 rtl:rotate-180" />
                  </button>
                ) : (
                  <button type="button" className="btn" disabled={submitting} onClick={() => void submit(false)}>{T("پایان و تحویل آزمون", "Finish & submit")}</button>
                )}
              </div>
            </>
          )}
        </div>

        <aside className="card h-fit p-4">
          <p className="mb-2 text-sm font-bold">{T("نقشهٔ سؤال‌ها", "Question map")}</p>
          <div className="grid grid-cols-5 gap-2">
            {questions.map((item, i) => {
              const ans = answers[item.id];
              const answered = !(ans === undefined || ans === null || ans === "" || (Array.isArray(ans) && ans.length === 0));
              const cls = i === index ? "bg-[var(--color-orange)] text-[var(--color-charcoal)]" : flags[item.id] ? "bg-[var(--color-gold)] text-[var(--color-charcoal)]" : answered ? "bg-[var(--color-turquoise)] text-white" : "card-quiet";
              return (
                <button key={item.id} type="button" className={`grid aspect-square place-items-center rounded text-sm font-bold ${cls}`} onClick={() => setIndex(i)} aria-label={T(`سؤال ${i + 1}${answered ? " (پاسخ داده شده)" : ""}${flags[item.id] ? " (نشان‌شده)" : ""}`, `Question ${i + 1}${answered ? " (answered)" : ""}${flags[item.id] ? " (flagged)" : ""}`)} aria-current={i === index ? "true" : undefined}>
                  {numText(i + 1, locale)}
                </button>
              );
            })}
          </div>
          <ul className="mt-3 space-y-1 text-xs muted">
            <li><span className="me-1 inline-block size-2.5 rounded-sm bg-[var(--color-turquoise)]" />{T("پاسخ‌داده‌شده", "Answered")}</li>
            <li><span className="me-1 inline-block size-2.5 rounded-sm bg-[var(--color-gold)]" />{T("نشان‌شده", "Flagged")}</li>
            <li><span className="me-1 inline-block size-2.5 rounded-sm bg-[var(--color-orange)]" />{T("سؤال فعلی", "Current")}</li>
          </ul>
        </aside>
      </div>
    </div>
  );
}

function QuestionInput({ q, value, locale, onChange, onCommit, disabled }: { q: Rec; value: unknown; locale: Locale; onChange: (value: unknown) => void; onCommit: () => void; disabled: boolean }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const type = String(q.type);
  const choices = choicesOf(q.options);

  if (type === "MCQ") {
    return (
      <fieldset className="space-y-2">
        <legend className="sr-only">{T("گزینه‌ها", "Choices")}</legend>
        {choices.map((c) => (
          <label key={c} className={`flex cursor-pointer items-center gap-3 rounded border p-3 text-sm ${value === c ? "border-[var(--color-orange)] bg-[var(--color-orange)]/10" : ""}`} style={{ borderColor: value === c ? undefined : "var(--line)" }}>
            <input type="radio" name={`q-${q.id}`} className="size-4 accent-[var(--color-orange)]" checked={value === c} disabled={disabled} onChange={() => onChange(c)} />
            <span dir="auto">{c}</span>
          </label>
        ))}
      </fieldset>
    );
  }
  if (type === "TRUE_FALSE") {
    return (
      <fieldset className="flex flex-wrap gap-3">
        <legend className="sr-only">{T("درست یا نادرست", "True or false")}</legend>
        {["true", "false"].map((c) => (
          <label key={c} className={`flex cursor-pointer items-center gap-2 rounded border px-4 py-2.5 text-sm ${String(value) === c ? "border-[var(--color-orange)] bg-[var(--color-orange)]/10" : ""}`} style={{ borderColor: String(value) === c ? undefined : "var(--line)" }}>
            <input type="radio" name={`q-${q.id}`} className="size-4 accent-[var(--color-orange)]" checked={String(value) === c} disabled={disabled} onChange={() => onChange(c)} />
            {trueFalseLabel(c, locale)}
          </label>
        ))}
      </fieldset>
    );
  }
  if (type === "MULTI") {
    const selected: string[] = Array.isArray(value) ? (value as string[]) : [];
    const toggle = (c: string) => {
      if (selected.includes(c)) onChange(selected.filter((x) => x !== c));
      else onChange([...selected, c]);
    };
    return (
      <fieldset className="space-y-2">
        <legend className="mb-2 text-xs muted">{T("همهٔ گزینه‌های درست را انتخاب کنید.", "Select all correct choices.")}</legend>
        {choices.map((c) => (
          <label key={c} className={`flex cursor-pointer items-center gap-3 rounded border p-3 text-sm ${selected.includes(c) ? "border-[var(--color-orange)] bg-[var(--color-orange)]/10" : ""}`} style={{ borderColor: selected.includes(c) ? undefined : "var(--line)" }}>
            <input type="checkbox" className="size-4 accent-[var(--color-orange)]" checked={selected.includes(c)} disabled={disabled} onChange={() => toggle(c)} />
            <span dir="auto">{c}</span>
          </label>
        ))}
      </fieldset>
    );
  }
  if (type === "MATCHING") {
    const opts = (q.options ?? {}) as { left?: { id: string; text: string }[]; right?: { id: string; text: string }[] };
    const map: Record<string, string> = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, string>) : {};
    return (
      <div className="space-y-3">
        <p className="text-xs muted">{T("برای هر مورد در ستون راست، معادل درست را از فهرست انتخاب کنید.", "For each item on the left, choose its match from the list.")}</p>
        {(opts.left ?? []).map((l) => (
          <div key={l.id} className="grid items-center gap-2 sm:grid-cols-2">
            <span className="rounded border px-3 py-2 text-sm" style={{ borderColor: "var(--line)" }} dir="auto">{l.text}</span>
            <select
              className="select"
              aria-label={T(`معادل ${l.text}`, `Match for ${l.text}`)}
              value={map[l.id] ?? ""}
              disabled={disabled}
              onChange={(e) => onChange({ ...map, [l.id]: e.target.value })}
            >
              <option value="">{T("انتخاب کنید…", "Select…")}</option>
              {(opts.right ?? []).map((r) => (
                <option key={r.id} value={r.id}>{r.text}</option>
              ))}
            </select>
          </div>
        ))}
      </div>
    );
  }
  if (type === "FILL_BLANK") {
    return (
      <div>
        <label className="label" htmlFor={`q-${q.id}`}>{T("پاسخ خود را بنویسید", "Type your answer")}</label>
        <input id={`q-${q.id}`} className="input" dir="auto" value={typeof value === "string" ? value : ""} disabled={disabled} onChange={(e) => onChange(e.target.value)} onBlur={onCommit} autoComplete="off" />
      </div>
    );
  }
  if (type==="SPEAKING") {
    const id=value && typeof value==="object" && "fileId" in value ? String(value.fileId) : undefined;
    return <MediaInput key={q.id} locale={locale} purpose="speaking" disabled={disabled} fileId={id} onSaved={fileId=>onChange({fileId})}/>;
  }
  return (
    <div>
      <label className="label" htmlFor={`q-${q.id}`}>
        {type === "ESSAY" ? T("پاسخ تشریحی خود را بنویسید", "Write your essay answer") : T("پاسخ خود را بنویسید", "Write your answer")}
      </label>
      <textarea id={`q-${q.id}`} className="textarea" dir="auto" rows={type === "ESSAY" ? 8 : 3} maxLength={5000} value={typeof value === "string" ? value : ""} disabled={disabled} onChange={(e) => onChange(e.target.value)} onBlur={onCommit} />
      <p className="mt-1 text-xs muted">{T("این سؤال توسط مدرس نمره‌دهی می‌شود.", "This question is graded manually by a teacher.")}</p>
    </div>
  );
}

function GradeReviewForm({ locale, attemptId }: { locale: Locale; attemptId: string }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const act = useAct();
  const [reason, setReason] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await act.run(() => apiPost(`student/attempts/${attemptId}/grade-review`, { reason }), T("درخواست بازبینی شما ثبت شد و برای مدرس ارسال گردید.", "Your review request was submitted to the teacher."));
    if (ok) setReason("");
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <FlashBar act={act} locale={locale} />
      <div>
        <label className="label" htmlFor="review-reason">{T("دلیل درخواست بازبینی (حداقل ۱۰ نویسه)", "Reason for review (at least 10 characters)")}</label>
        <textarea id="review-reason" className="textarea" required minLength={10} maxLength={1500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={T("مثلاً پاسخ سؤال ۳ درست ارزیابی نشده است…", "e.g. my answer to question 3 was not marked correctly…")} />
      </div>
      <button type="submit" className="btn" disabled={act.busy}>{T("ارسال درخواست بازبینی", "Send review request")}</button>
    </form>
  );
}
