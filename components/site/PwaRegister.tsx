"use client";

import { useEffect, useState } from "react";
import { SITE } from "@/lib/content/site";
import type { Locale } from "@/content/levels";

/** Registers the service worker in production, shows connectivity state and offers a reload when a new build is waiting. */
export function PwaRegister({ locale }: { locale: Locale }) {
  const t = SITE[locale];
  const [offline, setOffline] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let cancelled = false;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((reg) => {
        if (cancelled) return;
        if (reg.waiting) setWaiting(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          installing?.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) setWaiting(installing);
          });
        });
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!offline && !waiting) return null;
  return (
    <div role="status" className="no-print fixed inset-x-0 bottom-0 z-50 flex flex-wrap items-center justify-center gap-3 bg-charcoal px-4 py-2 text-sm text-ivory">
      {offline && <span>{t.common.offline}</span>}
      {waiting && (
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
            waiting.postMessage({ type: "SKIP_WAITING" });

          }}
        >
          {locale === "fa" ? "به‌روزرسانی نسخه" : "Update to the new version"}
        </button>
      )}
    </div>
  );
}
