import { redirect } from "next/navigation";
import type { Locale } from "@/content/levels";
import { getCurrentSession } from "@/lib/auth/session";
import { href, portalHref } from "@/components/site/paths";
import { PortalShell } from "./PortalShell";
import { PortalRouter } from "./PortalRouter";
import type { PortalRole } from "./nav";
import { NAV } from "./nav";

const ROLE: Record<PortalRole, "STUDENT" | "TEACHER" | "ADMIN"> = { STUDENT: "STUDENT", TEACHER: "TEACHER", ADMIN: "ADMIN" };

/**
 * Server entry for every portal route. Reads the session, redirects guests to login (with a return path)
 * and sends signed-in users of another role to their own portal.
 */
export async function renderPortal(locale: Locale, role: PortalRole, rawSection: string[]) {
  const section = rawSection.filter(Boolean);
  const base = portalHref(locale, ROLE[role], section.length ? section.join("/") : undefined);
  const session = await getCurrentSession().catch(() => null);
  if (!session) redirect(`${href(locale, "/login")}?next=${encodeURIComponent(base)}`);
  if (session.user.role !== role) redirect(portalHref(locale, session.user.role));
  const first = section[0] ?? "";
  const known = NAV[role].some((i) => i.key === first);
  const activeKey = known ? first : first === "classes" && section.length > 1 ? "academic" : "";
  const user = {
    id: session.user.id,
    firstName: session.user.firstName,
    lastName: session.user.lastName,
    role,
    locale: session.user.locale,
    theme: session.user.theme,
    mobile: session.user.mobile ?? undefined,
    nationalId: session.user.nationalId ?? undefined,
    email: session.user.email ?? undefined,
    notifyInApp: session.user.notifyInApp,
    notifyPush: session.user.notifyPush,
  };
  return (
    <PortalShell locale={locale} role={role} activeKey={activeKey} user={user}>
      <PortalRouter locale={locale} role={role} section={section} user={user} />
    </PortalShell>
  );
}
