"use client";

import { useState, useEffect, useRef, type FormEvent } from "react";
import type { Locale } from "@/content/levels";
import { apiPut, useApi } from "@/lib/client/api";
import { FlashBar, Panel, useAct, weekdayName, minutesLabel, type Rec } from "../ui";

const DAYS = [0, 1, 2, 3, 4, 5, 6];

export function TeacherAvailability({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("teacher/availability");
  const saveAct = useAct();
  const nextId = useRef(0);
  const [windows, setWindows] = useState<{ id: number; weekday: number; startMinute: string; endMinute: string }[]>([]);

  useEffect(() => {
    if (q.data?.windows) {
      setWindows(q.data.windows.map((w: Rec) => ({
        id: nextId.current++,
        weekday: w.weekday,
        startMinute: minutesLabel(w.startMinute),
        endMinute: minutesLabel(w.endMinute),
      })));
    }
  }, [q.data]);

  const addRow = () => {
    setWindows([...windows, { id: nextId.current++, weekday: 1, startMinute: "09:00", endMinute: "12:00" }]);
  };

  const removeRow = (idx: number) => {
    setWindows(windows.filter((_, i) => i !== idx));
  };

  const parseMinute = (hhmm: string): number => {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const payload = { windows: windows.map(w => ({ weekday: Number(w.weekday), startMinute: parseMinute(w.startMinute), endMinute: parseMinute(w.endMinute) })) };
    const ok = await saveAct.run(() => apiPut("teacher/availability", payload), T("زمان‌های در دسترس ذخیره شد.", "Availability saved."));
    if (ok) q.reload();
  };

  return (
    <div>
      <Panel title={T("زمان‌های در دسترس", "Availability")} lead={T("ساعت‌های مشاوره و حضور شما برای برنامه‌ریزی کلاس توسط مدیریت.", "Your availability windows for class scheduling by the academy management.")}>
        <FlashBar act={saveAct} locale={locale} />
        {q.error && <div className="mb-3 p-3 rounded bg-red/10 border border-red/20 text-sm text-red">{q.error.message || T("خطا در بارگذاری", "Error loading")}</div>}
        <form onSubmit={save} className="space-y-3">
          <div className="overflow-x-auto border border-ivory/15 rounded">
            <table className="table min-w-full">
              <thead>
                <tr>
                  <th>{T("روز", "Day")}</th>
                  <th>{T("از ساعت", "From")}</th>
                  <th>{T("تا ساعت", "To")}</th>
                  <th className="text-center"></th>
                </tr>
              </thead>
              <tbody>
                {windows.length === 0 && (
                  <tr><td colSpan={4} className="p-4 text-center text-sm muted">{T("هیچ زمانی ثبت نشده است. ابتدا یک بازه زمانی اضافه کنید.", "No availability set. Add a time window first.")}</td></tr>
                )}
                {windows.map((w, i) => (
                  <tr key={w.id}>
                    <td>
                      <select className="select" value={String(w.weekday)} onChange={(ev) => {
                        const nw = { ...w, weekday: Number(ev.target.value) };
                        const nwins = [...windows]; nwins[i] = nw; setWindows(nwins);
                      }}>
                        {DAYS.map(d => (
                          <option key={d} value={String(d)}>{weekdayName(d, locale)}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input type="time" className="input" value={w.startMinute} onChange={(ev) => {
                        const nw = { ...w, startMinute: ev.target.value };
                        const nwins = [...windows]; nwins[i] = nw; setWindows(nwins);
                      }} />
                    </td>
                    <td>
                      <input type="time" className="input" value={w.endMinute} onChange={(ev) => {
                        const nw = { ...w, endMinute: ev.target.value };
                        const nwins = [...windows]; nwins[i] = nw; setWindows(nwins);
                      }} />
                    </td>
                    <td className="text-center">
                      <button type="button" className="btn btn-sm btn-outline" onClick={() => removeRow(i)}>{T("حذف", "Remove")}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-outline" onClick={addRow}>{T("افزودن بازه زمانی", "Add time window")}</button>
            <button type="submit" className="btn" disabled={saveAct.busy}>{saveAct.busy ? T("در حال ذخیره…", "Saving…") : T("ذخیرهٔ تغییرات", "Save changes")}</button>
          </div>
          <p className="mt-2 text-xs muted">{T("حداقل طول هر بازه ۱۵ دقیقه است و بازه‌های یک روز نمی‌توانند تداخل داشته باشند.", "Each window must be at least 15 minutes and windows on the same day cannot overlap.")}</p>
        </form>
      </Panel>
    </div>
  );
}
