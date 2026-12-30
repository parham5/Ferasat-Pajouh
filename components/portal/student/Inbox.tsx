"use client";
import { PushControl } from "@/components/portal/PushControl";

import {VoiceDraft,VoicePlayer} from "@/components/portal/VoiceDraft";
import { chatCopy, messageSeen } from "@/content/copy";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import type { Locale } from "@/content/levels";
import { apiPost, uploadFile, useApi } from "@/lib/client/api";
import { Empty, Flash, Icon, StatusBadge } from "@/components/ui/kit";
import { href, portalHref } from "@/components/site/paths";
import { FlashBar, Panel, Pill, Query, dateText, numText, useAct, type Rec } from "../ui";
import { applyStoredTheme } from "../PortalShell";
import type { PortalUser } from "../PortalShell";

/* ============================== Messages ============================== */

const TICKET_CATEGORIES: Record<string, [string, string]> = {
  GENERAL: ["عمومی", "General"],
  CLASSES: ["کلاس‌ها", "Classes"],
  FINANCE: ["مالی", "Finance"],
  EXAMS: ["آزمون‌ها", "Exams"],
  TECHNICAL: ["فنی", "Technical"],
};

export function StudentMessages({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const params = useSearchParams();
  const q = useApi<Rec>("student/conversations");
  const [selected, setSelected] = useState<string | null>(params.get("c") || params.get("conversation"));
  const detail = useApi<Rec>(selected ? `student/conversations/${selected}/messages` : null);
  const act = useAct();
  const sendAct = useAct();
  const [recording,setRecording]=useState(false);
  const [text, setText] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const pick = (id: string) => {
    if (sendAct.busy || selected === id) return;
    setText("");
    setFile(null);
    setSelected(id);
    sendAct.clear();
    act.clear();
  };

  useEffect(() => {
    if (selected && detail.data) endRef.current?.scrollIntoView({ block: "nearest" });
  }, [detail.data, selected]);

  const startSupport = async () => {
    const res = await act.run(() => apiPost<{ conversationId: string }>("student/conversations/support"));
    if (res?.conversationId) {
      pick(res.conversationId);
      q.reload();
    }
  };
  const startTeacher = async () => {
    if (!teacherId) return;
    const res = await act.run(() => apiPost<{ conversationId: string }>("student/conversations/teacher", { teacherId }));
    if (res?.conversationId) {
      setTeacherId("");
      pick(res.conversationId);
      q.reload();
    }
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected || (!text.trim() && !file) || recording || sendAct.busy || detail.data?.conversation?.id !== selected) return;
    const ok = await sendAct.run(async () => {
      const fileId = file ? (await uploadFile(file, "message")).id : undefined;
      return apiPost(`student/conversations/${selected}/messages`, { body: text.trim() || (file?.type.startsWith("audio/")?chatCopy[locale].voice:chatCopy[locale].file), fileId });
    });
    if (ok) {
      setText("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      detail.reload();
      q.reload();
    }
  };

  const convTitle = (c: Rec) => c.title || c.class?.code || T("گفت‌وگو", "Conversation");
  const chat = detail.data?.conversation?.id === selected ? detail.data : null;
  const other = (chat?.conversation?.participants ?? []).filter((p: Rec) => p.user?.role !== "STUDENT");

  return (
    <Query q={q} locale={locale}>
      {(d) => (
        <div>
          <div className="mb-3"><FlashBar act={act} locale={locale} /></div>
          <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
            <div>
              <Panel title={T("گفت‌وگوها", "Conversations")} pad={false}>
                {d.conversations?.length ? (
                  <ul className="divide-y" style={{ borderColor: "var(--line)" }}>
                    {d.conversations.map((c: Rec) => (
                      <li key={c.id}>
                        <button type="button" onClick={() => pick(c.id)} className={`block w-full px-4 py-3 text-start text-sm hover:bg-[var(--panel-2)] ${selected === c.id ? "bg-[var(--panel-2)]" : ""}`} aria-current={selected === c.id ? "true" : undefined}>
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate font-semibold">{convTitle(c)}</span>
                            {c.unread > 0 && <span className="badge badge-orange">{numText(c.unread, locale)}</span>}
                          </span>
                          <span className="mt-0.5 block truncate text-xs muted">{c.messages?.[0] ? c.messages[0].body : T("هنوز پیامی ندارد.", "No messages yet.")}</span>
                          <span className="mt-0.5 block text-[0.7rem] muted">{c.type === "SUPPORT" ? chatCopy[locale].support : c.type === "GROUP" ? T("گفت‌وگوی کلاس", "Class group") : T("گفت‌وگوی مستقیم", "Direct message")} · {dateText(c.lastMessageAt, locale)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="p-4"><Empty icon="chat">{T("هنوز گفت‌وگویی ندارید.", "You have no conversations yet.")}</Empty></div>
                )}
              </Panel>

              <Panel title={T("گفت‌وگوی تازه", "Start a conversation")}>
                {!d.hasSupport && (
                  <div className="mb-3">
                    <button type="button" className="btn btn-sm w-full" disabled={act.busy} onClick={startSupport}>
                      <Icon name="shield" className="size-4" />
                      {T("ارتباط با پشتیبانی آموزشگاه", "Contact academy support")}
                    </button>
                  </div>
                )}
                <label className="label" htmlFor="msg-teacher">{T("پیام به مدرس", "Message a teacher")}</label>
                <div className="flex gap-2">
                  <select id="msg-teacher" className="select" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
                    <option value="">{T("انتخاب مدرس…", "Select teacher…")}</option>
                    {(d.teachers ?? []).map((t: Rec) => (
                      <option key={t.id} value={t.id}>{t.firstName} {t.lastName}</option>
                    ))}
                  </select>
                  <button type="button" className="btn btn-sm" disabled={!teacherId || act.busy} onClick={startTeacher}>{T("شروع", "Start")}</button>
                </div>
                <p className="mt-2 text-xs muted">{T("پیام‌های مستقیم با مدرسان کلاس‌های شما و پشتیبانی آموزشگاه در این بخش است. گفت‌وگوی خصوصی بین زبان‌آموزان در دسترس نیست.", "Direct messages with your class teachers and academy support live here. Private student-to-student chat is not available.")}</p>
              </Panel>
            </div>

            <Panel title={selected ? convTitle(chat?.conversation ?? {}) : T("یک گفت‌وگو را انتخاب کنید", "Select a conversation")} pad={false}>
              {!selected ? (
                <div className="p-6"><Empty icon="chat">{T("از فهرست کنار، یک گفت‌وگو را باز کنید یا گفت‌وگوی تازه‌ای شروع کنید.", "Open a conversation from the list or start a new one.")}</Empty></div>
              ) : detail.error ? (
                <div className="p-4"><Flash error={detail.error} locale={locale} onClear={detail.reload} /></div>
              ) : !chat ? (
                <div className="p-4"><span className="spinner" /></div>
              ) : (
                <div className="flex flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs muted" style={{ borderColor: "var(--line)" }}>
                    <span>
                      {chat.conversation.type === "SUPPORT" ? chatCopy[locale].support : chat.conversation.type === "GROUP" ? T("گفت‌وگوی کلاس", "Class conversation") : T("گفت‌وگوی مستقیم", "Direct message")}
                      {chat.conversation.class ? ` · ${chat.conversation.class.code}` : ""}
                      {other.length ? ` · ${other.map((p: Rec) => `${p.user.firstName} ${p.user.lastName}`).join("، ")}` : ""}
                    </span>
                    <button type="button" className="link" onClick={() => detail.reload()}><Icon name="refresh" className="size-4" /></button>
                  </div>
                  <div className="scroll-thin max-h-[26rem] min-h-64 space-y-3 overflow-y-auto p-4">
                    {chat.messages?.length ? (
                      chat.messages.map((m: Rec) => {
                        const mine = m.mine === true;
                        return (
                          <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                            <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${mine ? "bg-[var(--color-orange)]/15" : "card-quiet"}`}>
                              <p className="mb-0.5 text-xs font-semibold muted">{m.sender?.firstName} {m.sender?.lastName} · {dateText(m.createdAt, locale, true)}{m.read && ` · ${messageSeen[locale]}`}</p>
                              <p className="whitespace-pre-line leading-6">{m.body}</p>
                              {m.file?.mime?.startsWith("audio/") && <VoicePlayer src={`/api/files/${m.file.id}`} text={m.body} locale={locale} />}
                            {m.file && (
                                <a className="link mt-1 inline-flex items-center gap-1 text-xs" href={`/api/files/${m.file.id}`} target="_blank" rel="noreferrer">
                                  <Icon name="download" className="size-3.5" />
                                  {m.file.originalName}
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <p className="py-8 text-center text-sm muted">{T("هنوز پیامی در این گفت‌وگو نیست. نخستین پیام را بنویسید.", "No messages yet. Write the first one.")}</p>
                    )}
                    <div ref={endRef} />
                  </div>
                  <form key={selected} onSubmit={send} className="border-t p-3" style={{ borderColor: "var(--line)" }}>
                    <FlashBar act={sendAct} locale={locale} />
                    <label className="sr-only" htmlFor="msg-body">{T("متن پیام", "Message")}</label>
                    <textarea id="msg-body" className="textarea" rows={2} maxLength={4000} required={!file} placeholder={T("پیام خود را بنویسید…", "Write your message…")} value={text} onChange={(e) => setText(e.target.value)} />
                    <VoiceDraft text={text} locale={locale} file={file} disabled={sendAct.busy} onBusy={setRecording} change={next=>{setFile(next);if(fileRef.current)fileRef.current.value="";}}/>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <label className="link inline-flex min-w-0 cursor-pointer items-center gap-1 break-all text-sm focus-within:outline-2">
                        <Icon name="upload" className="size-4" />
                        {file ? file.name : T("پیوست فایل (اختیاری)", "Attach a file (optional)")}
                        <input ref={fileRef} disabled={recording || sendAct.busy} type="file" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                      </label>
                      <button type="submit" className="btn btn-sm" disabled={recording || sendAct.busy || (!text.trim() && !file)}>
                        <Icon name="send" className="size-4 rtl:rotate-180" />
                        {sendAct.busy ? T("در حال ارسال…", "Sending…") : T("ارسال", "Send")}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </Panel>
          </div>
        </div>
      )}
    </Query>
  );
}

/* ============================== Tickets ============================== */

export function StudentTickets({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/tickets");
  const createAct = useAct();
  const replyAct = useAct();
  const [form, setForm] = useState({ subject: "", category: "GENERAL", body: "" });
  const [openId, setOpenId] = useState<string | null>(null);
  const [reply, setReply] = useState("");

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const res = await createAct.run(() => apiPost<{ ticket: Rec }>("student/tickets", form), T("تیکت شما ثبت شد و به‌زودی پاسخ داده می‌شود.", "Your ticket was submitted and will be answered soon."));
    if (res) {
      setForm({ subject: "", category: "GENERAL", body: "" });
      q.reload();
    }
  };
  const sendReply = async (e: FormEvent, id: string) => {
    e.preventDefault();
    const ok = await replyAct.run(() => apiPost(`student/tickets/${id}/replies`, { body: reply }), T("پاسخ شما ثبت شد.", "Your reply was added."));
    if (ok) {
      setReply("");
      q.reload();
    }
  };
  const close = async (id: string) => {
    if (!window.confirm(T("این تیکت بسته شود؟ پس از بستن، امکان ارسال پاسخ جدید نیست.", "Close this ticket? You cannot reply after closing."))) return;
    await replyAct.run(() => apiPost(`student/tickets/${id}/close`), T("تیکت بسته شد.", "Ticket closed."));
    q.reload();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <Panel title={T("ثبت تیکت پشتیبانی", "New support ticket")} lead={T("پرسش‌های آموزشی، مالی یا فنی خود را اینجا مطرح کنید.", "Ask your academic, finance or technical questions here.")}>
        <FlashBar act={createAct} locale={locale} />
        <form onSubmit={create} className="space-y-3">
          <div>
            <label className="label" htmlFor="tk-subject">{T("موضوع", "Subject")}</label>
            <input id="tk-subject" className="input" required minLength={3} maxLength={150} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="tk-cat">{T("دسته", "Category")}</label>
            <select id="tk-cat" className="select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {Object.entries(TICKET_CATEGORIES).map(([k, v]) => (
                <option key={k} value={k}>{T(v[0], v[1])}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="tk-body">{T("شرح درخواست", "Details")}</label>
            <textarea id="tk-body" className="textarea" required minLength={5} maxLength={3000} rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </div>
          <button type="submit" className="btn w-full" disabled={createAct.busy}>{T("ارسال تیکت", "Submit ticket")}</button>
        </form>
      </Panel>

      <div>
        <FlashBar act={replyAct} locale={locale} />
        <Query q={q} locale={locale}>
          {(d) =>
            d.tickets?.length ? (
              <div className="space-y-4">
                {d.tickets.map((t: Rec) => (
                  <article key={t.id} className="card p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="eyebrow">{T(TICKET_CATEGORIES[t.category]?.[0] ?? t.category, TICKET_CATEGORIES[t.category]?.[1] ?? t.category)} · {dateText(t.createdAt, locale)}</p>
                        <h3 className="font-bold">{t.subject}</h3>
                      </div>
                      <StatusBadge status={t.status} locale={locale} />
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm leading-7">{t.body}</p>
                    {t.replies?.length > 0 && (
                      <ul className="mt-3 space-y-2 border-t pt-3" style={{ borderColor: "var(--line)" }}>
                        {t.replies.map((r: Rec) => (
                          <li key={r.id} className={`rounded p-3 text-sm ${r.author?.role === "STUDENT" ? "bg-[var(--color-orange)]/10" : "card-quiet"}`}>
                            <p className="mb-1 text-xs font-semibold muted">{r.author?.firstName} {r.author?.lastName} ({r.author?.role === "STUDENT" ? T("شما", "You") : T("پشتیبانی", "Support")}) · {dateText(r.createdAt, locale, true)}</p>
                            <p className="whitespace-pre-line leading-6">{r.body}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                    {t.status !== "CLOSED" ? (
                      openId === t.id ? (
                        <form onSubmit={(e) => sendReply(e, t.id)} className="mt-3 space-y-2">
                          <textarea className="textarea" rows={2} required maxLength={3000} placeholder={T("پاسخ خود را بنویسید…", "Write your reply…")} value={reply} onChange={(e) => setReply(e.target.value)} />
                          <div className="flex gap-2">
                            <button type="submit" className="btn btn-sm" disabled={replyAct.busy}>{T("ارسال پاسخ", "Send reply")}</button>
                            <button type="button" className="btn btn-sm btn-outline" onClick={() => { setOpenId(null); setReply(""); }}>{T("انصراف", "Cancel")}</button>
                          </div>
                        </form>
                      ) : (
                        <div className="mt-3 flex gap-2">
                          <button type="button" className="btn btn-sm btn-outline" onClick={() => setOpenId(t.id)}>{T("پاسخ", "Reply")}</button>
                          <button type="button" className="btn btn-sm btn-outline" disabled={replyAct.busy} onClick={() => close(t.id)}>{T("بستن تیکت", "Close ticket")}</button>
                        </div>
                      )
                    ) : (
                      <p className="mt-2 text-xs muted">{T("این تیکت بسته شده است.", "This ticket is closed.")}</p>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <Empty icon="ticket">{T("هنوز تیکتی ثبت نکرده‌اید.", "You have not submitted any tickets yet.")}</Empty>
            )
          }
        </Query>
      </div>
    </div>
  );
}

/* ============================== Notifications ============================== */

export function StudentNotifications({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("notifications");
  const act = useAct();
  const mark = async (id: string) => {
    await act.run(() => apiPost(`notifications/${id}/read`));
    q.reload();
  };
  const markAll = async () => {
    await act.run(() => apiPost("notifications/read-all"), T("همهٔ اعلان‌ها خوانده شدند.", "All notifications marked as read."));
    q.reload();
  };
  return (
    <Query q={q} locale={locale}>
      {(d) => (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div>
            <Panel title={T("اعلان‌های من", "My notifications")} actions={<button type="button" className="btn btn-sm btn-outline" disabled={act.busy || !d.unread} onClick={markAll}>{T("خواندن همه", "Mark all read")}</button>}>
              <FlashBar act={act} locale={locale} />
              {d.notifications?.length ? (
                <ul className="divide-y" style={{ borderColor: "var(--line)" }}>
                  {d.notifications.map((n: Rec) => (
                    <li key={n.id} className={`flex items-start justify-between gap-3 py-3 ${n.readAt ? "opacity-70" : ""}`}>
                      <div className="min-w-0">
                        <p className="font-semibold">{locale === "fa" ? n.titleFa : n.titleEn}{!n.readAt && <span className="badge badge-orange ms-2">{T("تازه", "New")}</span>}</p>
                        <p className="mt-0.5 whitespace-pre-line text-sm muted">{locale === "fa" ? n.bodyFa : n.bodyEn}</p>
                        <p className="mt-1 text-xs muted">{dateText(n.createdAt, locale, true)}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {n.link && <a className="link text-sm" href={href(locale, n.link)}>{T("مشاهده", "Open")}</a>}
                        {!n.readAt && <button type="button" className="link text-xs" disabled={act.busy} onClick={() => mark(n.id)}>{T("خواندم", "Mark read")}</button>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty icon="bell">{T("هنوز اعلانی ندارید.", "You have no notifications yet.")}</Empty>
              )}
            </Panel>
          </div>
          <div>
            <Panel title={T("اطلاعیه‌های آموزشگاه", "Academy announcements")}>
              {d.announcements?.length ? (
                <ul className="space-y-3">
                  {d.announcements.map((a: Rec) => (
                    <li key={a.id} className="card-quiet p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold">{locale === "fa" ? a.titleFa : a.titleEn}</p>
                        {a.pinned && <Pill tone="orange">{T("سنجاق‌شده", "Pinned")}</Pill>}
                      </div>
                      <p className="mt-1 whitespace-pre-line muted">{locale === "fa" ? a.bodyFa : a.bodyEn}</p>
                      <p className="mt-1 text-xs muted">{dateText(a.publishedAt, locale)}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty icon="megaphone">{T("اطلاعیه‌ای منتشر نشده است.", "No announcements published.")}</Empty>
              )}
            </Panel>
          </div>
        </div>
      )}
    </Query>
  );
}

/* ============================== Surveys ============================== */

export function StudentSurveys({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("student/surveys");
  const act = useAct();
  const [answers, setAnswers] = useState<Record<string, Record<string, string | number>>>({});
  const [okSurvey, setOkSurvey] = useState<string | null>(null);

  const answeredIds = useMemo(() => new Set((q.data?.responses ?? []).map((r: Rec) => r.surveyId)), [q.data]);

  const submit = async (survey: Rec) => {
    const surveyAnswers = answers[survey.id] ?? {};
    const questions = (survey.questions ?? []) as Rec[];
    const payload: Record<string, string | number> = {};
    for (const qu of questions) {
      const v = surveyAnswers[qu.id];
      if (qu.type === "RATING") payload[qu.id] = Number(v ?? qu.min ?? 1);
      else payload[qu.id] = v === undefined ? "" : v;
    }
    const res = await act.run(() => apiPost(`student/surveys/${survey.id}/respond`, { answers: payload }), T("پاسخ شما ثبت شد. سپاس از مشارکت!", "Your response was recorded. Thank you!"));
    if (res) {
      setOkSurvey(survey.id);
      q.reload();
    }
  };

  return (
    <Query q={q} locale={locale}>
      {(d) => (
        <div>
          <FlashBar act={act} locale={locale} />
          {d.surveys?.length ? (
            <div className="space-y-5">
              {d.surveys.map((s: Rec) => {
                const done = answeredIds.has(s.id) || okSurvey === s.id;
                const questions = (s.questions ?? []) as Rec[];
                const mine = d.responses?.find((r: Rec) => r.surveyId === s.id);
                return (
                  <article key={s.id} className="card p-4 md:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-lg font-bold">{locale === "fa" ? s.titleFa : s.titleEn}</h3>
                        {(s.descriptionFa || s.descriptionEn) && <p className="mt-1 text-sm muted">{locale === "fa" ? s.descriptionFa : s.descriptionEn}</p>}
                      </div>
                      {done && <Pill tone="ok">{T("پاسخ داده‌شده", "Submitted")}</Pill>}
                    </div>
                    {done ? (
                      <div className="mt-4">
                        <p className="text-sm muted">{T("پاسخ شما ثبت شده است:", "Your recorded answers:")}</p>
                        <ul className="mt-2 space-y-1 text-sm">
                          {questions.map((qu) => {
                            const value = mine?.answers?.[qu.id];
                            const shown = Array.isArray(value) ? value.join("، ") : value === undefined || value === "" ? "—" : String(value);
                            return (
                              <li key={qu.id} className="card-quiet p-2.5">
                                <span className="block text-xs muted">{locale === "fa" ? qu.textFa : qu.textEn}</span>
                                <span>{shown}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ) : (
                      <form
                        className="mt-4 space-y-4"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void submit(s);
                        }}
                      >
                        {questions.map((qu) => {
                          const cur = answers[s.id]?.[qu.id];
                          const set = (v: string | number) => setAnswers((prev) => ({ ...prev, [s.id]: { ...(prev[s.id] ?? {}), [qu.id]: v } }));
                          const name = `sv-${s.id}-${qu.id}`;
                          if (qu.type === "RATING") {
                            const min = Number(qu.min ?? 1);
                            const max = Number(qu.max ?? 5);
                            const range = Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i);
                            return (
                              <fieldset key={qu.id}>
                                <legend className="label">{locale === "fa" ? qu.textFa : qu.textEn}</legend>
                                <div className="flex flex-wrap gap-2">
                                  {range.map((n) => (
                                    <label key={n} className={`cursor-pointer rounded border px-3 py-1.5 text-sm ${cur === n ? "border-[var(--color-orange)] bg-[var(--color-orange)]/15 font-bold" : ""}`} style={{ borderColor: cur === n ? undefined : "var(--line)" }}>
                                      <input type="radio" name={name} className="sr-only" checked={cur === n} onChange={() => set(n)} />
                                      {numText(n, locale)}
                                    </label>
                                  ))}
                                </div>
                              </fieldset>
                            );
                          }
                          if (qu.type === "CHOICE") {
                            return (
                              <fieldset key={qu.id}>
                                <legend className="label">{locale === "fa" ? qu.textFa : qu.textEn}</legend>
                                <div className="space-y-1.5">
                                  {(qu.options ?? []).map((opt: string) => (
                                    <label key={opt} className="flex cursor-pointer items-center gap-2 text-sm">
                                      <input type="radio" name={name} className="size-4 accent-[var(--color-orange)]" checked={cur === opt} onChange={() => set(opt)} />
                                      {opt}
                                    </label>
                                  ))}
                                </div>
                              </fieldset>
                            );
                          }
                          return (
                            <div key={qu.id}>
                              <label className="label" htmlFor={name}>{locale === "fa" ? qu.textFa : qu.textEn}</label>
                              <textarea id={name} className="textarea" rows={3} maxLength={2000} value={typeof cur === "string" ? cur : ""} onChange={(e) => set(e.target.value)} />
                            </div>
                          );
                        })}
                        <button type="submit" className="btn" disabled={act.busy}>{T("ثبت پاسخ نظرسنجی", "Submit survey")}</button>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <Empty icon="help">{T("در حال حاضر نظرسنجی فعالی وجود ندارد.", "There is no active survey right now.")}</Empty>
          )}
        </div>
      )}
    </Query>
  );
}

/* ============================== Settings ============================== */

const THEMES: { value: string; fa: string; en: string }[] = [
  { value: "system", fa: "پیروی از سیستم", en: "Follow system" },
  { value: "light", fa: "روشن", en: "Light" },
  { value: "dark", fa: "تیره", en: "Dark" },
  { value: "ivory", fa: "عاجی (روشن)", en: "Ivory (light)" },
  { value: "bazaar-night", fa: "شب بازار (تیره)", en: "Bazaar night (dark)" },
  { value: "turquoise", fa: "فیروزه‌ای (روشن)", en: "Turquoise (light)" },
];

export function StudentSettings({ locale, user }: { locale: Locale; user: PortalUser }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const summary = useApi<Rec>("student/summary");
  const act = useAct();
  const [form, setForm] = useState({
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email ?? "",
    ageGroup: "",
    guardianName: "",
    guardianMobile: "",
    locale: (user.locale === "EN" ? "EN" : "FA") as "FA" | "EN",
    theme: user.theme || "system",
    notifyInApp: user.notifyInApp ?? true,
  });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (hydrated || !summary.data) return;
    const p = summary.data.profile;
    setForm((f) => ({ ...f, ageGroup: p?.ageGroup ?? "ADULTS", guardianName: p?.guardianName ?? "", guardianMobile: p?.guardianMobile ?? "" }));
    setHydrated(true);
  }, [summary.data, hydrated]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await act.run(async () => {
      return apiPost("student/settings", form);
    }, T("تنظیمات ذخیره شد.", "Settings saved."));
    if (ok) {
      try {
        window.localStorage.setItem("ferasat-theme", form.theme);
      } catch {
        /* storage may be unavailable in private mode */
      }
      applyStoredTheme(form.theme);
      const nextLocale = form.locale === "EN" ? "en" : "fa";
      if (nextLocale !== locale) {
        const path = window.location.pathname;
        const target = nextLocale === "en" ? `/en${path.startsWith("/en") ? path.slice(3) : path}` : path.replace(/^\/en(?=\/|$)/, "") || "/";
        window.location.href = target;
      }
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Panel title={T("مشخصات و ترجیحات", "Profile & preferences")}>
        <FlashBar act={act} locale={locale} />
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="st-first">{T("نام", "First name")}</label>
            <input id="st-first" className="input" required maxLength={60} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="st-last">{T("نام خانوادگی", "Last name")}</label>
            <input id="st-last" className="input" required maxLength={60} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="st-mobile">{T("شمارهٔ همراه", "Mobile number")}</label>
            <input id="st-mobile" className="input" dir="ltr" value={user.mobile ?? ""} disabled readOnly />
            <p className="mt-1 text-xs muted">{T("تغییر شمارهٔ همراه از طریق واحد آموزش امکان‌پذیر است.", "Changing your mobile number is handled by the academy office.")}</p>
          </div>
          <div>
            <label className="label" htmlFor="st-email">{T("رایانامه (اختیاری)", "Email (optional)")}</label>
            <input id="st-email" type="email" className="input" dir="ltr" maxLength={120} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="st-age">{T("گروه سنی", "Age group")}</label>
            <select id="st-age" className="select" value={form.ageGroup} onChange={(e) => setForm({ ...form, ageGroup: e.target.value })}>
              <option value="CHILDREN">{T("کودکان", "Children")}</option>
              <option value="TEENAGERS">{T("نوجوانان", "Teenagers")}</option>
              <option value="ADULTS">{T("بزرگسالان", "Adults")}</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="st-locale">{T("زبان سامانه", "Interface language")}</label>
            <select id="st-locale" className="select" value={form.locale} onChange={(e) => setForm({ ...form, locale: e.target.value as "FA" | "EN" })}>
              <option value="FA">فارسی</option>
              <option value="EN">English</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="st-guardian">{T("نام سرپرست (برای زبان‌آموزان زیر ۱۸ سال)", "Guardian name (for learners under 18)")}</label>
            <input id="st-guardian" className="input" maxLength={100} value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="st-gmobile">{T("همراه سرپرست", "Guardian mobile")}</label>
            <input id="st-gmobile" className="input" dir="ltr" maxLength={20} value={form.guardianMobile} onChange={(e) => setForm({ ...form, guardianMobile: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="st-theme">{T("پوستهٔ نمایش", "Theme")}</label>
            <select id="st-theme" className="select" value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value })}>
              {THEMES.map((t) => (
                <option key={t.value} value={t.value}>{T(t.fa, t.en)}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-5 sm:col-span-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--color-orange)]" checked={form.notifyInApp} onChange={(e) => setForm({ ...form, notifyInApp: e.target.checked })} />
              {T("اعلان درون‌برنامه‌ای", "In-app notifications")}
            </label>
            <PushControl locale={locale} />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className="btn" disabled={act.busy}>{T("ذخیرهٔ تنظیمات", "Save settings")}</button>
          </div>
        </form>
      </Panel>
      <div>
        <Panel title={T("راهنمای شروع", "Getting-started guide")} lead={T("راهنمای گام‌به‌گام را می‌توانید هر زمان دوباره ببینید.", "You can replay the step-by-step guide at any time.")}>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={act.busy}
            onClick={async () => {
              const ok = await act.run(() => apiPost("student/onboarding", { action: "reset" }), T("راهنمای شروع دوباره فعال شد.", "The getting-started guide is active again."));
              if (ok) window.location.href = portalHref(locale, "STUDENT", "");
            }}
          >
            <Icon name="refresh" className="size-4" />
            {T("نمایش دوبارهٔ راهنمای شروع", "Show the getting-started guide again")}
          </button>
        </Panel>
        <Panel title={T("راهنما", "Notes")}>
          <ul className="list-disc space-y-2 ps-5 text-sm muted">
            <li>{T("شمارهٔ همراه شما شناسهٔ ورود به سامانه است.", "Your mobile number is your sign-in identifier.")}</li>
            <li>{T("برای تغییر گذرواژه از صفحهٔ ورود گزینهٔ «فراموشی گذرواژه» را بزنید.", "To change your password, use “Forgot password” on the sign-in page.")}</li>
            <li>{T("پوستهٔ «شب بازار» و «تیره» ظاهر تیره را فعال می‌کنند.", "“Bazaar night” and “Dark” enable the dark appearance.")}</li>
            <li>{T("اگر زیر ۱۸ سال دارید، مشخصات سرپرست را کامل کنید تا همکاران آموزشگاه در موارد لازم با ایشان هماهنگ کنند.", "If you are under 18, complete your guardian details so the academy can coordinate when needed.")}</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}
