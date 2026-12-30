"use client";
import { dashboardStudentCount } from "@/content/copy";
import type { Locale } from "@/content/levels";
import { useApi } from "@/lib/client/api";
import { Empty, Icon, StatusBadge } from "@/components/ui/kit";
import { portalHref } from "@/components/site/paths";
import { Panel, Query, dateText, numText, type Rec } from "../ui";
export function AdminDashboard({ locale }: { locale: Locale }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const q = useApi<Rec>("admin/summary");
  const data = q.data ?? {};
  const counts = data.counts ?? {};
  const finance = data.finance ?? {};
  return (
    <Query q={q} locale={locale}>
      {(d) => (
        <div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card flex items-start gap-3 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange">
                <Icon name="users" />
              </span>
              <div className="min-w-0">
                <p className="text-xs muted">{dashboardStudentCount[locale]}</p>
                <p className="display text-2xl leading-tight">{numText(counts.students ?? 0, locale)}</p>
              </div>
            </div>
            <div className="card flex items-start gap-3 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange">
                <Icon name="book" />
              </span>
              <div className="min-w-0">
                <p className="text-xs muted">{T("كلاس‌هاي فعال", "Active classes")}</p>
                <p className="display text-2xl leading-tight">{numText(counts.activeClasses ?? 0, locale)}</p>
              </div>
            </div>
            <div className="card flex items-start gap-3 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange">
                <Icon name="send" />
              </span>
              <div className="min-w-0">
                <p className="text-xs muted">{T("درآنجات در انتظار", "Pending requests")}</p>
                <p className="display text-2xl leading-tight">
                  {numText((counts.pendingRegistrations ?? 0) + (counts.pendingService ?? 0), locale)}
                </p>
              </div>
            </div>
            <div className="card flex items-start gap-3 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded bg-orange/15 text-orange">
                <Icon name="wallet" />
              </span>
              <div className="min-w-0">
                <p className="text-xs muted">{T("مانده نپرده تات", "Outstanding")}</p>
                <p className="display text-2xl leading-tight">{numText(finance.outstanding ?? 0, locale)}</p>
              </div>
            </div>
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Panel
              title={T("درآنجات تازه", "New requests")}
              actions={
                <a className="link text-sm" href={portalHref(locale, "ADMIN", "requests")}>
                  {T("مديريت آنچهات", "Manage requests")}
                </a>
              }
            >
              {d.recentAudit?.length ? (
                <ul className="space-y-2">
                  {d.recentAudit.map((a: Rec) => (
                    <li key={a.id} className="card-quiet flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <span>
                        <span className="block font-semibold">{a.action}</span>
                        <span className="text-xs muted">
                          {a.actorId} · {dateText(a.createdAt, locale)}
                        </span>
                      </span>
                      <StatusBadge status={a.action === "SUPPORT_TICKET_CREATED" ? "PENDING" : "INFO"} locale={locale} />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-4">
                  <Empty icon="send">{T("هیچ آنچهایی نیست.", "No requests.")}</Empty>
                </div>
              )}
            </Panel>
            <Panel title={T("سامانه", "System status")} pad={false}>
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 rounded border" style={{ borderColor: "var(--line)" }}>
                  <span>{T("وضعيت سامانه", "System status")}</span>
                  <span className="badge badge-ok">{T("فعال", "Active")}</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded border" style={{ borderColor: "var(--line)" }}>
                  <span>{T("دیتايه", "Database")}</span>
                  <span className="badge badge-ok">{T("متصل", "Connected")}</span>
                </div>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </Query>
  );
}
