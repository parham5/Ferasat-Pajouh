"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Locale } from "@/content/levels";
import { ApiClientError, errorMessage, fieldErrors } from "@/lib/client/api";

export const L = (locale: Locale | string, fa: string, en: string) => (locale === "fa" || locale === "FA" ? fa : en);

/* ---------- Icons (inline, currentColor) ---------- */

const PATHS: Record<string, string> = {
  home: "M3 11.5 12 3l9 8.5V21h-6v-6H9v6H3z",
  book: "M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zm16 0h-4a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h5z",
  calendar: "M4 5h16v16H4zM4 9h16M8 3v4M16 3v4",
  exam: "M6 3h9l4 4v14H6zM14 3v5h5M9 13l2 2 4-4",
  task: "M5 4h14v16H5zM9 9h6M9 13h6M9 17h4",
  chart: "M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3",
  wallet: "M3 6h18v14H3zM3 9h18M16 14h3",
  certificate: "M6 3h12v12H6zM9 7h6M9 10h4M9 15l-2 6 5-3 5 3-2-6",
  roadmap: "M5 19V9m0 0 5-3 5 3 4-2v10l-4 2-5-3-5 3M5 9V5",
  chat: "M4 5h16v11H9l-5 4z",
  bell: "M6 17h12l-1-2V10a5 5 0 0 0-10 0v5zM10 20h4",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
  users: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 3-5 6-5s6 2 6 5M16 11a3 3 0 1 0 0-6M15 15c3 0 6 2 6 5",
  logout: "M10 4H4v16h6M14 8l4 4-4 4M18 12H9",
  plus: "M12 5v14M5 12h14",
  check: "M5 12l5 5L20 7",
  x: "M6 6l12 12M18 6 6 18",
  menu: "M4 7h16M4 12h16M4 17h16",
  sun: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19",
  moon: "M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  search: "M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5",
  upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
  play: "M7 4l13 8-13 8z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  star: "M12 3l2.7 5.6 6.1.8-4.5 4.2 1.2 6-5.5-3-5.5 3 1.2-6L3.2 9.4l6.1-.8z",
  coin: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v10M9 9.5c0-1 1.3-1.5 3-1.5s3 .5 3 1.5-1.3 1.5-3 1.5-3 .5-3 1.5 1.3 1.5 3 1.5 3-.5 3-1.5",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  ticket: "M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM12 7v2M12 13v2",
  folder: "M3 6h6l2 2h10v11H3z",
  edit: "M4 20h4L20 8l-4-4L4 16zM14 6l4 4",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5",
  download: "M12 4v12M7 11l5 5 5-5M4 20h16",
  arrow: "M5 12h14M13 6l6 6-6 6",
  spark: "M12 2l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
  avatar: "M12 3a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM5 21c0-4 3-7 7-7s7 3 7 7",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  megaphone: "M4 10v4h3l7 5V5L7 10zM17 9c2 1 2 5 0 6",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 1-1 1.9M12 17h.01",
  arrowLeft: "M19 12H5M11 6l-6 6 6 6",
  external: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  lock: "M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3",
  send: "M4 12l16-8-6 16-3-7z",
  refresh: "M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4",
  viber: "M12 3C7 3 3 6.5 3 11c0 2.5 1.2 4.7 3.2 6.2L5 21l4-1.6c1 .3 2 .4 3 .4 5 0 9-3.5 9-8.8S17 3 12 3z",
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 12a6 6 0 0 0 12 0M12 18v3M9 21h6",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  flag: "M5 21V4M5 4h12l-1 4 1 4H5",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  building: "M4 21V8l8-5 8 5v13M9 21v-6h6v6M8 10h.01M12 10h.01M16 10h.01",
  phone: "M5 4h4l2 5-2.5 1.5c1 2.5 3 4.5 5.5 5.5L15.5 13l5 2v4a2 2 0 0 1-2 2C10 20.5 3.5 14 3 6a2 2 0 0 1 2-2z",
};

export function Icon({ name, className = "size-5", title }: { name: keyof typeof PATHS | string; className?: string; title?: string }) {
  const d = PATHS[name] ?? PATHS.spark;
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden={title ? undefined : true} role={title ? "img" : undefined} aria-label={title}>
      {title ? <title>{title}</title> : null}
      <path d={d} />
    </svg>
  );
}

/* ---------- Feedback ---------- */

export function Spinner({ label }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm muted">
      <span className="spin inline-block size-4 rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
      {label}
    </span>
  );
}

export function Notice({ tone = "info", children, onClose }: { tone?: "info" | "ok" | "warn" | "bad"; children: ReactNode; onClose?: () => void }) {
  const styles: Record<string, string> = {
    info: "border-turquoise/40 bg-turquoise/10 text-ink",
    ok: "border-turquoise/50 bg-turquoise/15 text-ink",
    warn: "border-gold bg-gold/20 text-ink",
    bad: "border-bad bg-bad/10 text-ink",
  };
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={`flex items-start justify-between gap-3 rounded border px-3 py-2 text-sm ${styles[tone]}`} style={tone === "bad" ? { borderColor: "var(--bad)" } : undefined}>
      <div className="min-w-0 grow">{children}</div>
      {onClose && (
        <button type="button" onClick={onClose} className="min-h-6 min-w-6 shrink-0 opacity-70 hover:opacity-100" aria-label="Close">
          <Icon name="x" className="size-4" />
        </button>
      )}
    </div>
  );
}

export function Empty({ children, icon = "folder" }: { children: ReactNode; icon?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded border border-dashed px-4 py-8 text-center text-sm muted" style={{ borderColor: "var(--line-strong)" }}>
      <Icon name={icon} className="size-7 opacity-60" />
      <div>{children}</div>
    </div>
  );
}

export function Flash({ error, ok, onClear, locale }: { error?: unknown; ok?: string | null; onClear?: () => void; locale: Locale }) {
  if (!error && !ok) return null;
  if (error) {
    return (
      <Notice tone="bad" onClose={onClear}>
        {typeof error === "string" ? error : <ErrorText error={error} locale={locale} />}
      </Notice>
    );
  }
  return (
    <Notice tone="ok" onClose={onClear}>
      {ok}
    </Notice>
  );
}

export function ErrorText({ error, locale }: { error: unknown; locale: Locale }) {
  const fields = fieldErrors(error);
  const entries = Object.entries(fields);
  return (
    <span>
      {errorMessage(error, locale)}
      {entries.length > 0 && (
        <span className="mt-1 block text-xs opacity-90">
          {entries.map(([k, v]) => `${k}: ${v}`).join(" · ")}
        </span>
      )}
    </span>
  );
}

/* ---------- Form helpers ---------- */

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string; children: (id: string) => ReactNode; htmlFor?: string }) {
  const auto = useId();
  const id = htmlFor ?? auto;
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {children(id)}
      {hint && <p className="mt-1 text-xs muted">{hint}</p>}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

export function PageHead({ eyebrow, title, lead, actions }: { eyebrow?: string; title: string; lead?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h1 className="display text-2xl md:text-4xl">{title}</h1>
        {lead && <p className="mt-2 muted">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, icon }: { label: string; value: ReactNode; sub?: ReactNode; icon?: string }) {
  return (
    <div className="card flex items-start gap-3 p-4">
      {icon && (
        <span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange">
          <Icon name={icon} />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-xs muted">{label}</p>
        <p className="display text-2xl leading-tight">{value}</p>
        {sub && <p className="mt-0.5 text-xs muted">{sub}</p>}
      </div>
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    /* biome-ignore lint/a11y/useKeyWithClickEvents: backdrop click closes the native dialog; Escape is handled by the dialog */
    <dialog
      ref={ref}
      className="sheet"
      style={{ width: wide ? "min(52rem, calc(100vw - 2rem))" : undefined, color: "var(--ink)", background: "var(--panel)" }}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b px-5 py-3" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
        <h2 className="text-lg font-bold">{title}</h2>
        <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded hover:bg-black/5" aria-label="Close">
          <Icon name="x" />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

export function StatusBadge({ status, locale }: { status: string; locale: Locale }) {
  const table: Record<string, [string, string, string]> = {
    ACTIVE: ["فعال", "Active", "badge-ok"],
    COMPLETED: ["تکمیل‌شده", "Completed", "badge-ok"],
    PLANNED: ["برنامه‌ریزی‌شده", "Planned", "badge-warn"],
    CANCELLED: ["لغوشده", "Cancelled", "badge-bad"],
    WITHDRAWN: ["انصراف", "Withdrawn", "badge-bad"],
    PENDING: ["در انتظار", "Pending", "badge-warn"],
    APPROVED: ["تأییدشده", "Approved", "badge-ok"],
    REJECTED: ["ردشده", "Rejected", "badge-bad"],
    ENROLLED: ["ثبت‌نام‌شده", "Enrolled", "badge-ok"],
    DONE: ["انجام‌شده", "Done", "badge-ok"],
    NEW: ["تازه", "New", "badge-orange"],
    CONTACTED: ["تماس گرفته‌شده", "Contacted", "badge-warn"],
    SCHEDULED: ["زمان‌بندی‌شده", "Scheduled", "badge-ok"],
    CLOSED: ["بسته", "Closed", "badge"],
    RESOLVED: ["حل‌شده", "Resolved", "badge-ok"],
    OPEN: ["باز", "Open", "badge-orange"],
    ANSWERED: ["پاسخ داده‌شده", "Answered", "badge-ok"],
    PAID: ["پرداخت‌شده", "Paid", "badge-ok"],
    PARTIAL: ["پرداخت جزئی", "Partial", "badge-warn"],
    UNPAID: ["پرداخت‌نشده", "Unpaid", "badge-bad"],
    REVERSED: ["برگشت‌خورده", "Reversed", "badge-bad"],
    DRAFT: ["پیش‌نویس", "Draft", "badge-warn"],
    PUBLISHED: ["منتشرشده", "Published", "badge-ok"],
    VALID: ["معتبر", "Valid", "badge-ok"],
    REVOKED: ["لغوشده", "Revoked", "badge-bad"],
    SUSPENDED: ["معلق", "Suspended", "badge-bad"],
    IN_PROGRESS: ["در حال انجام", "In progress", "badge-warn"],
    SUBMITTED: ["تحویل‌شده", "Submitted", "badge-ok"],
    GRADED: ["نمره‌دهی‌شده", "Graded", "badge-ok"],
    LATE: ["با تأخیر", "Late", "badge-warn"],
    EXPIRED: ["منقضی", "Expired", "badge-bad"],
    RETURNED: ["بازگردانده‌شده", "Returned", "badge-warn"],
    TEACHER_RESPONDED: ["پاسخ مدرس", "Teacher responded", "badge-warn"],
    USED: ["استفاده‌شده", "Used", "badge"],
    EXPIRED_RECOVERY: ["منقضی", "Expired", "badge-bad"],
  };
  const entry = table[status] ?? [status, status, "badge"];
  return <span className={`badge ${entry[2]}`}>{L(locale, entry[0], entry[1])}</span>;
}

/** Resets flash state when an action starts. */
export function useFlash() {
  const [error, setError] = useState<unknown>(null);
  const [ok, setOk] = useState<string | null>(null);
  const clear = () => {
    setError(null);
    setOk(null);
  };
  return { error, ok, setError, setOk, clear };
}

export { ApiClientError };
