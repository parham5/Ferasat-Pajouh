"use client";

import { useState } from "react";
import type { Locale } from "@/content/levels";
import { useApi } from "@/lib/client/api";
import { Empty, StatusBadge } from "@/components/ui/kit";
import { Panel, Query, dateText, type Rec } from "../ui";

const WEEKDAYS_FA = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];
const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function TeacherSchedule({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);

  const today = new Date();
  const defaultFrom = today.toISOString().slice(0, 10);
  const defaultTo = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);

  const [from,setFrom]=useState(defaultFrom);
  const [to,setTo]=useState(defaultTo);
  const [range,setRange]=useState({from:defaultFrom,to:defaultTo});
  const q=useApi<Rec>("teacher/schedule?"+new URLSearchParams({from:range.from+"T00:00:00+03:30",to:range.to+"T23:59:59.999+03:30"}));
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Panel title={T("برنامهٔ کلاس‌ها", "Class schedule")} lead={T("نشست‌های کلاس‌های شما در بازهٔ زمانی انتخاب‌شده.", "Your class sessions in the selected time window.")} pad={false}>
          <div className="grid gap-3 sm:grid-cols-4 mt-4">
            <div>
              <label htmlFor="from" className="label block text-xs mb-1">{T("از تاریخ", "From date")}</label>
              <input type="date" className="input" id="from" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label htmlFor="to" className="label block text-xs mb-1">{T("تا تاریخ", "To date")}</label>
              <input type="date" className="input" id="to" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className="flex items-end">
              <button type="button" className="btn w-full" disabled={!from||!to||from>to} onClick={() => setRange({from,to})}>{T("نمایش", "Show")}</button>
            </div>
            <div className="flex items-end">
              <button type="button" className="btn btn-outline w-full" onClick={() => { setFrom(defaultFrom); setTo(defaultTo); setRange({from:defaultFrom,to:defaultTo}); }}>{T("بازنشانی", "Reset")}</button>
            </div>
          </div>
        </Panel>
      </div>

      <Query q={q} locale={locale}>
        {(d) => {
          const sessions = d.sessions ?? [];
          if (!sessions.length) {
            return <div className="mt-4"><Empty icon="calendar">{T("هیچ نشستی در این بازه یافت نشد.", "No sessions found in this window.")}</Empty></div>;
          }

          const groups = new Map<string, Rec[]>();
          for (const s of sessions) {
            const key = new Date(s.startsAt).toISOString().slice(0, 10);
            groups.set(key, [...(groups.get(key) ?? []), s]);
          }

          const weekdayMap = locale === "fa" ? WEEKDAYS_FA : WEEKDAYS_EN;

          return (
            <div className="mt-4 space-y-4">
              {Array.from(groups.entries()).map(([day, daySessions]) => {
                const d = new Date(day);
                const wd = weekdayMap[d.getDay() ?? 0];
                return (
                  <section key={day} className="card overflow-hidden">
                    <h3 className="border-b px-4 py-2 text-sm font-bold" style={{ borderColor: "var(--line)" }}>
                      {dateText(day, locale)} <span className="muted text-xs">({wd})</span>
                    </h3>
                    <ul>
                      {daySessions.map((s) => (
                        <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 text-sm last:border-b-0" style={{ borderColor: "var(--line)" }}>
                          <span>
                            <span className="block font-semibold">{locale === "fa" ? s.class?.course?.titleFa : s.class?.course?.titleEn} <span className="muted">({s.class?.code})</span></span>
                            <span className="muted">{dateText(s.startsAt, locale, true)} — {dateText(s.endsAt, locale, true)} · {s.roomName ?? "—"} · {s.kind}</span>
                          </span>
                          <StatusBadge status={s.status} locale={locale} />
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          );
        }}
      </Query>
    </div>
  );
}
