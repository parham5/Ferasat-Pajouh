"use client";

import { useCallback, useState, type ReactNode } from "react";
import type { Locale } from "@/content/levels";
import { errorMessage, type ApiClientError } from "@/lib/client/api";
import { Flash, Icon, Spinner } from "@/components/ui/kit";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/format";

/** Loosely typed record for JSON payloads coming from the API. */
/* biome-ignore lint/suspicious/noExplicitAny: API JSON payloads are validated field-by-field at render time */
export type Rec = Record<string, any>;

export type QueryState<T> = { data: T | null; error: ApiClientError | null; loading: boolean; reload: () => void };

export function Loading({ label }: { label?: string }) {
  return (
    <div className="flex min-h-32 items-center justify-center p-6">
      <Spinner label={label} />
    </div>
  );
}

export function Query<T>({ q, locale, children }: { q: QueryState<T>; locale: Locale; children: (data: T) => ReactNode }) {
  if (q.error) {
    return (
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm" role="alert">
        <span>{errorMessage(q.error, locale)}</span>
        <button type="button" className="btn btn-sm btn-outline" onClick={q.reload}>
          <Icon name="refresh" className="size-4" />
          {locale === "fa" ? "تلاش دوباره" : "Retry"}
        </button>
      </div>
    );
  }
  if (!q.data) return <Loading />;
  return <>{children(q.data)}</>;
}

/** Mutation helper: runs an async action and exposes busy/error/success state for a Flash bar. */
export function useAct() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [ok, setOk] = useState<string | null>(null);
  const run = useCallback(async <T,>(fn: () => Promise<T>, okMsg?: string): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const result = await fn();
      if (okMsg) setOk(okMsg);
      return result;
    } catch (err) {
      setError(err);
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  const clear = useCallback(() => {
    setError(null);
    setOk(null);
  }, []);
  return { busy, error, ok, setOk, setError, clear, run };
}

export type Act = ReturnType<typeof useAct>;

export function FlashBar({ act, locale }: { act: Pick<Act, "error" | "ok" | "clear">; locale: Locale }) {
  return (
    <div className="mb-4 [&:empty]:hidden">
      <Flash error={act.error} ok={act.ok} onClear={act.clear} locale={locale} />
    </div>
  );
}

/** Card section with a header row. */
export function Panel({ title, lead, actions, children, pad = true, id }: { title?: ReactNode; lead?: ReactNode; actions?: ReactNode; children: ReactNode; pad?: boolean; id?: string }) {
  return (
    <section id={id} className="card mb-5 overflow-hidden">
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3" style={{ borderColor: "var(--line)" }}>
          <div className="min-w-0">
            {title && <h2 className="text-base font-bold">{title}</h2>}
            {lead && <p className="mt-0.5 text-xs muted">{lead}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={pad ? "p-4" : ""}>{children}</div>
    </section>
  );
}

export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="table-wrap">{children}</div>;
}

export function Pill({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "orange" | "ok" | "warn" | "bad" }) {
  const cls = tone === "default" ? "badge" : `badge badge-${tone}`;
  return <span className={cls}>{children}</span>;
}

export function Lg({ locale, fa, en }: { locale: Locale; fa: string; en: string }) {
  return <>{locale === "fa" ? fa : en}</>;
}

export function dateText(value: unknown, locale: Locale, withTime = false): string {
  const text = String(value ?? "");
  return withTime ? formatDateTime(text || null, locale) : formatDate(text || null, locale);
}

export function numText(value: unknown, locale: Locale): string {
  return value === null || value === undefined || Number.isNaN(Number(value)) ? "—" : formatNumber(Number(value), locale);
}

export function moneyText(value: unknown, locale: Locale): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return locale === "fa" ? "اعلام توسط آموزشگاه" : "Announced by the academy";
  return formatMoney(Number(value), locale);
}

export function FileLink({ file, label }: { file: { id: string; originalName?: string } | null | undefined; label?: string }) {
  if (!file) return null;
  return (
    <a className="link inline-flex items-center gap-1 text-sm" href={`/api/files/${file.id}`} target="_blank" rel="noreferrer">
      <Icon name="download" className="size-4" />
      {label ?? file.originalName ?? file.id}
    </a>
  );
}

/** Native select bound to a string. */
export function Select({ value, onChange, children, id, name, "aria-label": ariaLabel }: { value: string; onChange: (value: string) => void; children: ReactNode; id?: string; name?: string; "aria-label"?: string }) {
  return (
    <select id={id} name={name} aria-label={ariaLabel} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
      {children}
    </select>
  );
}

export function Check({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="size-4 accent-[var(--color-orange)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

const WEEKDAYS = {
  fa: ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};

export function weekdayName(weekday: number, locale: Locale): string {
  return (locale === "fa" ? WEEKDAYS.fa : WEEKDAYS.en)[weekday] ?? String(weekday);
}

export function minutesLabel(minute: number): string {
  const h = Math.floor(minute / 60) % 24;
  const m = minute % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Converts an ISO/date value to the value format accepted by input[type=datetime-local]. */
export function toLocalInput(value: unknown): string {
  if (!value) return "";
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function toDateInput(value: unknown): string {
  if (!value) return "";
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A tiny keyed tabs component. */
export function Tabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: string }[]; value: K; onChange: (key: K) => void }) {
  return (
    <div className="tabs mb-4" role="tablist">
      {tabs.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={value === t.key} className="tab" onClick={() => onChange(t.key)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
