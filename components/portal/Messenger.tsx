"use client";

import {VoiceDraft,VoicePlayer} from "@/components/portal/VoiceDraft";
import { chatCopy, messageSeen } from "@/content/copy";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import type { Locale } from "@/content/levels";
import { apiPost, uploadFile, useApi } from "@/lib/client/api";
import { Empty, Flash, Icon, Spinner } from "@/components/ui/kit";
import { FlashBar, Panel, Query, dateText, numText, useAct, type Rec } from "./ui";

const ROLE_LABEL: Record<string, [string, string]> = { STUDENT: ["زبان‌آموز", "Student"], TEACHER: ["مدرس", "Teacher"], ADMIN: ["مدیریت", "Admin"] };

/** Shared inbox used by teacher and admin portals. Students have a dedicated inbox with extra start-conversation controls. */
export function Messenger({ locale, listPath, messagesPath, sendPath, titleFa, titleEn }: { locale: Locale; listPath: string; messagesPath: (id: string) => string; sendPath: (id: string) => string; titleFa: string; titleEn: string }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const params = useSearchParams();
  const q = useApi<{ conversations: Rec[] }>(listPath);
  const [selected, setSelected] = useState<string | null>(params.get("conversation") || params.get("c"));
  const detail = useApi<Rec>(selected ? messagesPath(selected) : null);
  const sendAct = useAct();
  const [recording,setRecording]=useState(false);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected && detail.data) endRef.current?.scrollIntoView({ block: "nearest" });
  }, [detail.data, selected]);

  const convTitle = (c: Rec | undefined) => {
    if (!c) return T("گفت‌وگو", "Conversation");
    if (c.title) return c.title;
    if (c.class?.code) return `${T("کلاس", "Class")} ${c.class.code}`;
    const names = (c.participants ?? []).filter((p: Rec) => p.user?.role !== "ADMIN").map((p: Rec) => `${p.user.firstName} ${p.user.lastName}`);
    return names.length ? names.join("، ") : T("گفت‌وگو", "Conversation");
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected || (!text.trim() && !file) || recording || sendAct.busy || detail.data?.conversation?.id !== selected) return;
    const ok = await sendAct.run(async () => {
      const fileId = file ? (await uploadFile(file, "message")).id : undefined;
      return apiPost(sendPath(selected), { body: text.trim() || (file?.type.startsWith("audio/")?chatCopy[locale].voice:chatCopy[locale].file), fileId });
    });
    if (ok) {
      setText("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      detail.reload();
      q.reload();
    }
  };

  const chat = detail.data?.conversation?.id === selected ? detail.data : null;
  const participants = (chat?.conversation?.participants ?? []) as Rec[];

  return (
    <Query q={q} locale={locale}>
      {(d) => (
        <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <h1 className="sr-only">{T(titleFa,titleEn)}</h1>
          <Panel title={T(titleFa, titleEn)} pad={false}>
            {d.conversations?.length ? (
              <ul className="divide-y" style={{ borderColor: "var(--line)" }}>
                {d.conversations.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => { if (sendAct.busy || selected === c.id) return; setText(""); setFile(null); setSelected(c.id); sendAct.clear(); }} className={`block w-full px-4 py-3 text-start text-sm hover:bg-[var(--panel-2)] ${selected === c.id ? "bg-[var(--panel-2)]" : ""}`} aria-current={selected === c.id ? "true" : undefined}>
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold">{convTitle(c)}</span>
                        {c.unread > 0 && <span className="badge badge-orange">{numText(c.unread, locale)}</span>}
                      </span>
                      <span className="mt-0.5 block truncate text-xs muted">{c.messages?.[0] ? `${c.messages[0].sender?.firstName ?? ""}: ${c.messages[0].body}` : T("هنوز پیامی ندارد.", "No messages yet.")}</span>
                      <span className="mt-0.5 block text-[0.7rem] muted">{c.type === "SUPPORT" ? chatCopy[locale].support : c.type === "GROUP" ? T("گفت‌وگوی کلاس", "Class group") : T("گفت‌وگوی مستقیم", "Direct message")} · {dateText(c.lastMessageAt, locale)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4"><Empty icon="chat">{T("هنوز گفت‌وگویی ندارید. گفت‌وگوهای کلاسی هنگام بازشدن صفحهٔ کلاس ساخته می‌شوند.", "No conversations yet. Class conversations are created when a class page is opened.")}</Empty></div>
            )}
          </Panel>

          <Panel title={selected ? convTitle(chat?.conversation) : T("یک گفت‌وگو را انتخاب کنید", "Select a conversation")} pad={false}>
            {!selected ? (
              <div className="p-6"><Empty icon="chat">{T("از فهرست کنار یک گفت‌وگو را باز کنید.", "Open a conversation from the list.")}</Empty></div>
            ) : detail.error ? (
              <div className="p-4"><Flash error={detail.error} locale={locale} onClear={detail.reload} /></div>
            ) : !chat ? (
              <div className="p-6"><Spinner /></div>
            ) : (
              <div className="flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs muted" style={{ borderColor: "var(--line)" }}>
                  <span>
                    {chat.conversation.type === "SUPPORT" ? chatCopy[locale].support : chat.conversation.type === "GROUP" ? T("گفت‌وگوی کلاس", "Class conversation") : T("گفت‌وگوی مستقیم", "Direct message")}
                    {participants.length > 0 && ` · ${participants.map((p: Rec) => `${p.user.firstName} ${p.user.lastName} (${T(ROLE_LABEL[p.user.role]?.[0] ?? p.user.role, ROLE_LABEL[p.user.role]?.[1] ?? p.user.role)})`).join("، ")}`}
                  </span>
                  <button type="button" className="link" onClick={() => detail.reload()} aria-label={T("به‌روزرسانی", "Refresh")}><Icon name="refresh" className="size-4" /></button>
                </div>
                <div className="scroll-thin max-h-[26rem] min-h-64 space-y-3 overflow-y-auto p-4">
                  {chat.messages?.length ? (
                    chat.messages.map((m: Rec) => {
                      const alignEnd = m.mine === true;
                      return (
                        <div key={m.id} className={`flex ${alignEnd ? "justify-end" : "justify-start"}`}>
                          <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${alignEnd ? "bg-[var(--color-orange)]/15" : "card-quiet"}`}>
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
                    <p className="py-8 text-center text-sm muted">{T("هنوز پیامی در این گفت‌وگو نیست.", "No messages in this conversation yet.")}</p>
                  )}
                  <div ref={endRef} />
                </div>
                <form key={selected} onSubmit={send} className="border-t p-3" style={{ borderColor: "var(--line)" }}>
                  <FlashBar act={sendAct} locale={locale} />
                  <label className="sr-only" htmlFor="conv-body">{T("متن پیام", "Message")}</label>
                  <textarea id="conv-body" className="textarea" rows={2} maxLength={4000} required={!file} placeholder={T("پیام خود را بنویسید…", "Write your message…")} value={text} onChange={(e) => setText(e.target.value)} />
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
      )}
    </Query>
  );
}
