import { getCurrentSession } from "@/lib/auth/session";
import type { HeaderUser } from "./SiteHeader";

/** Reads the signed-in user for server-rendered public chrome. Never throws. */
export async function getHeaderUser(): Promise<HeaderUser> {
  try {
    const session = await getCurrentSession();
    if (!session) return null;
    return { firstName: session.user.firstName, role: session.user.role };
  } catch {
    return null;
  }
}
