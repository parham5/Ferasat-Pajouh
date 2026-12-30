"use client";
import {PushControl} from "./PushControl";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { Locale } from "@/content/levels";
import { apiPost, useApi } from "@/lib/client/api";
import { errorMessage } from "@/lib/client/api";
import { href, otherLocaleHref } from "@/components/site/paths";
import { Icon, Notice } from "@/components/ui/kit";
import { formatDateTime } from "@/lib/format";
import { NAV, ROLE_LABEL, isNavActive, navHref, type PortalRole } from "./nav";

export type PortalUser = {
  id: string;
  firstName: string;
  lastName: string;
  role: PortalRole;
  locale: string;
  theme: string;
  mobile?: string;
  nationalId?: string | null;
  email?: string | null;
  notifyInApp?: boolean;
  notifyPush?: boolean;
};

/** Applies a stored theme preference to <html data-theme>. Only light/dark tokens exist. */
export function applyStoredTheme(theme?: string | null) {
  const value = theme ?? (typeof window !== "undefined" ? window.localStorage.getItem("ferasat-theme") : null) ?? "system";
  if (typeof document === "undefined") return;
  const prefersDark = typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const dark = value === "dark" || value === "bazaar-night" || (value === "system" && prefersDark);
  if (dark) document.documentElement.dataset.theme = "dark";
  else if (value !== "system") document.documentElement.dataset.theme = "light";
  else delete document.documentElement.dataset.theme;
}

type NotificationRow = { id: string; type: string; titleFa: string; titleEn: string; bodyFa: string; bodyEn: string; link: string | null; readAt: string | null; createdAt: string };
type NotificationPayload = { notifications: NotificationRow[]; unread: number };

export function PortalShell({ locale, role, user, activeKey, children }: { locale: Locale; role: PortalRole; user: PortalUser; activeKey: string; children: ReactNode }) {
  const pathname = usePathname() || "/";
  const t = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const [interactive, setInteractive] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const [drawer, setDrawer] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [online, setOnline] = useState(true);
  const [authLost, setAuthLost] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);
  const items = NAV[role];
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const inbox = useApi<NotificationPayload>("notifications");

  const setInbox = inbox.setData;

  useEffect(() => {
    applyStoredTheme(user.theme);
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onScheme = () => applyStoredTheme();
    mq?.addEventListener?.("change", onScheme);
    return () => mq?.removeEventListener?.("change", onScheme);
  }, [user.theme]);

  const lastPath = useRef<string | null>(null);
  useEffect(() => {
    const changed = lastPath.current !== pathname;
    lastPath.current = pathname;
    if (!changed) return;
    setInteractive(true);
    setDrawer(false);
    setBellOpen(false);
  }, [pathname]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!drawer || !dialog) return;
    dialog.showModal();
    const desktop = window.matchMedia("(min-width: 64rem)");
    function resize() {
      if (desktop.matches) dialog?.close();
    }
    desktop.addEventListener("change", resize);
    return () => {
      desktop.removeEventListener("change", resize);
      dialog.close();
    };
  }, [drawer]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    let source: EventSource | undefined;
    let fallback: number | undefined;
    const sync = () => {

      window.dispatchEvent(new Event("fp-inbox"));
    };
    const stop = () => {
      source?.close();
      window.clearInterval(fallback);
    };
    let first = true;
    const connect = () => {
      stop();
      if (document.hidden || !navigator.onLine) { first=false; return; }
      if (!window.EventSource) {
        fallback = window.setInterval(sync, 45000);
        return;
      }
      source = new EventSource("/api/live");
      source.onopen = () => { if (!first) sync(); first = false; };
      source.onmessage = sync;
      source.onerror = () => {
        if (source?.readyState === EventSource.CLOSED) {
          stop();
          first = false;
          sync();
          fallback = window.setInterval(connect, 45000);
        }
      };
    };
    connect();
    document.addEventListener("visibilitychange", connect);
    window.addEventListener("online", connect);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", connect);
      window.removeEventListener("online", connect);
    };
  }, []);

  useEffect(() => {
    if (inbox.error?.status === 401) setAuthLost(true);
  }, [inbox.error]);

  useEffect(() => {
    if (!bellOpen) return;
    const onDown = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setBellOpen(false); bellRef.current?.querySelector("button")?.focus(); }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [bellOpen]);

  const logout = useCallback(async () => {
    try {
      await apiPost("auth/logout");
    } catch {
      /* cookie is cleared server-side even if the session was already gone */
    }
    window.location.href = href(locale, "/login");
  }, [locale]);

  const markRead = async (n: NotificationRow) => {
    if (!n.readAt) {
      try {
        await apiPost(`notifications/${n.id}/read`);
        setInbox((prev) => (prev ? { notifications: prev.notifications.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)), unread: Math.max(0, prev.unread - 1) } : prev));
      } catch {
        /* ignore */
      }
    }
    if (n.link) window.location.href = href(locale, n.link);
    else setBellOpen(false);
  };

  const markAll = async () => {
    try {
      await apiPost("notifications/read-all");
      setInbox((prev) => (prev ? { notifications: prev.notifications.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })), unread: 0 } : prev));
    } catch {
      /* ignore */
    }
  };

  const unread = inbox.data?.unread ?? 0;
  const rows = inbox.data?.notifications ?? [];
  const current = items.find((i) => i.key === activeKey);
  const langTarget = otherLocaleHref(locale, pathname);

  const sidebar = (
    <div className="flex h-full flex-col gap-4 p-4">
      <a href={href(locale, "/")} className="flex items-center gap-2.5 whitespace-nowrap px-1 font-semibold">
        <svg viewBox="0 0 28 34" className="h-7 w-auto fill-orange" aria-hidden="true">
          <path d="M0 34V16C0 9 5 6 14 0c9 6 14 9 14 16v18h-8V18c0-3-2-5-6-8-4 3-6 5-6 8v16z" />
        </svg>
        <span className="leading-tight">
          <span className="block text-sm">{locale === "fa" ? "فراست‌پژوه" : "Ferasat Pajouh"}</span>
          <span className="block text-[0.7rem] text-gold">{locale === "fa" ? ROLE_LABEL[role][0] : ROLE_LABEL[role][1]}</span>
        </span>
      </a>

      <nav aria-label={t("منوی پرتال", "Portal navigation")} className="scroll-thin flex grow flex-col gap-0.5 overflow-y-auto">
        {items.map((item) => (
          <a key={item.key || "home"} href={navHref(locale, role, item.key)} className="portal-nav-item" aria-current={activeKey === item.key || isNavActive(item, pathname, locale, role) ? "page" : undefined}>
            <Icon name={item.icon} className="size-[1.15rem]" />
            <span>{locale === "fa" ? item.fa : item.en}</span>
          </a>
        ))}
        {role === "STUDENT" && (
          <a href={href(locale, "/virtual-academy")} className="portal-nav-item mt-1 border border-dashed border-ivory/25">
            <Icon name="spark" className="size-[1.15rem] text-gold" />
            <span>{t("آکادمی مجازی", "Virtual academy")}</span>
            <Icon name="external" className="ms-auto size-3.5 opacity-70" />
          </a>
        )}
      </nav>

      <div className="rounded border border-ivory/15 p-3 text-xs">
        <p className="truncate font-semibold">{user.firstName} {user.lastName}</p>
        <p className="mt-0.5 truncate text-gold">{locale === "fa" ? ROLE_LABEL[role][0] : ROLE_LABEL[role][1]}</p>
        <button type="button" disabled={!interactive} onClick={logout} className="btn btn-sm btn-outline mt-2 w-full" style={{ color: "var(--color-ivory)" }}>
          <Icon name="logout" className="size-4" />
          {t("خروج", "Sign out")}
        </button>
      </div>
    </div>
  );

  return (
    <div className="portal-grid surface">
      <a href="#portal-main" className="btn sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50">
        {t("رفتن به محتوای اصلی", "Skip to main content")}
      </a>

      <aside className="portal-side no-print hidden lg:block" style={{ position: "sticky", top: 0, height: "100dvh" }}>
        {sidebar}
      </aside>

      {drawer && (
        <dialog ref={drawerRef} onClose={() => setDrawer(false)} className="no-print fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-transparent p-0 backdrop:bg-transparent" aria-label={t("منوی پرتال", "Portal navigation")}>
          <button type="button" className="absolute inset-0 bg-black/50" aria-label={t("بستن منو", "Close menu")} onClick={() => drawerRef.current?.close()} />
          <div className="portal-side absolute inset-y-0 start-0 w-72 max-w-[85vw] shadow-2xl">{sidebar}</div>
        </dialog>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-(--header) items-center gap-2 border-b bg-[var(--panel)] px-3 md:px-6" style={{ borderColor: "var(--line)" }}>
          <button type="button" className="grid size-11 place-items-center rounded lg:hidden" aria-label={t("باز کردن منو", "Open menu")} disabled={!interactive} aria-expanded={drawer} onClick={() => setDrawer(true)}>
            <Icon name="menu" />
          </button>
          <div className="min-w-0 grow">
            <p className="truncate text-sm font-bold md:text-base">{current ? (locale === "fa" ? current.fa : current.en) : t("پرتال", "Portal")}</p>
            <p className="hidden truncate text-[0.7rem] muted sm:block">{locale === "fa" ? ROLE_LABEL[role][0] : ROLE_LABEL[role][1]}</p>
          </div>

          <span className={`badge ${online ? "badge-ok" : "badge-bad"} hidden sm:inline-flex`} role="status" title={online ? t("اتصال برقرار است", "Connected") : t("اتصال قطع است", "Offline")}>
            <span className={`inline-block size-2 rounded-full ${online ? "bg-current" : "bg-current opacity-70"}`} aria-hidden="true" />
            {online ? t("آنلاین", "Online") : t("آفلاین", "Offline")}
          </span>

          <div className="relative" ref={bellRef}>
            <button type="button" className="relative grid size-11 place-items-center rounded hover:bg-black/5" aria-label={t(`${unread} اعلان خوانده‌نشده`, `${unread} unread notifications`)} aria-expanded={bellOpen} aria-haspopup="true" onClick={() => setBellOpen((v) => !v)}>
              <Icon name="bell" />
              {unread > 0 && (
                <span className="absolute end-1 top-1 grid min-w-5 place-items-center rounded-full bg-[var(--color-orange)] px-1 text-[0.65rem] font-bold leading-5 text-[var(--color-charcoal)]">{unread > 99 ? "99+" : unread}</span>
              )}
            </button>
            {bellOpen && (
              <div className="card fixed inset-x-3 top-16 z-40 sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:mt-2 sm:w-[22rem] overflow-hidden shadow-xl">
                <div className="flex items-center justify-between border-b px-3 py-2" style={{ borderColor: "var(--line)" }}>
                  <span className="text-sm font-bold">{t("اعلان‌ها", "Notifications")}</span>
                  <button type="button" className="link text-xs" onClick={markAll} disabled={unread === 0}>
                    {t("خواندن همه", "Mark all read")}
                  </button>
                </div>
                <div className="scroll-thin max-h-[min(24rem,60dvh)] overflow-y-auto">
                  <div className="px-3 py-2"><PushControl locale={locale} /></div>
                  {inbox.error && <p className="p-3 text-sm text-[var(--bad)]">{errorMessage(inbox.error, locale)}</p>}
                  {!inbox.error && rows.length === 0 && <p className="p-4 text-sm muted">{t("اعلانی ندارید.", "You have no notifications.")}</p>}
                  {rows.map((n) => (
                    <button key={n.id} type="button" onClick={() => markRead(n)} className={`block w-full border-b px-3 py-2.5 text-start text-sm hover:bg-[var(--panel-2)] ${n.readAt ? "opacity-70" : ""}`} style={{ borderColor: "var(--line)" }}>
                      <span className="flex items-start gap-2">
                        {!n.readAt && <span className="mt-1.5 inline-block size-2 shrink-0 rounded-full bg-[var(--color-orange)]" aria-hidden="true" />}
                        <span className="min-w-0">
                          <span className="block font-semibold">{locale === "fa" ? n.titleFa : n.titleEn}</span>
                          <span className="mt-0.5 block text-xs muted">{locale === "fa" ? n.bodyFa : n.bodyEn}</span>
                          <span className="mt-1 block text-[0.7rem] muted">{formatDateTime(n.createdAt, locale)}</span>
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <a href={langTarget} lang={locale === "fa" ? "en" : "fa"} hrefLang={locale === "fa" ? "en" : "fa"} className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-semibold hover:text-[var(--color-orange)]" aria-label={locale === "fa" ? "EN · English" : "فا · فارسی"}>
            <Icon name="globe" className="size-4" />
            <span className="hidden sm:inline">{locale === "fa" ? "EN" : "فا"}</span>
          </a>
          <a href={href(locale, "/")} className="hidden min-h-11 items-center gap-1 px-2 text-sm hover:text-[var(--color-orange)] lg:inline-flex">
            <Icon name="arrowLeft" className="size-4" />
            {t("سایت", "Website")}
          </a>
        </header>

        {authLost && (
          <div className="px-4 pt-4 md:px-8">
            <Notice tone="warn">
              {t("نشست شما به پایان رسیده است. ", "Your session has ended. ")}
              <a className="link" href={`${href(locale, "/login")}?next=${encodeURIComponent(pathname)}`}>
                {t("دوباره وارد شوید", "Sign in again")}
              </a>
            </Notice>
          </div>
        )}

        <main id="portal-main" className="min-w-0 grow p-4 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
