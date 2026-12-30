import type { Locale } from "@/content/levels";

/** Localised href for a public path. `path` should start with "/" (or be "/"). */
export function href(locale: Locale | string, path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (locale === "en") return clean === "/" ? "/en" : `/en${clean}`;
  return clean === "/" ? "/" : clean;
}

/** Switches the current path to the other language. */
export function otherLocaleHref(locale: Locale | string, pathname: string): string {
  if (locale === "en") {
    const stripped = pathname.replace(/^\/en(?=\/|$)/, "");
    return stripped || "/";
  }
  return pathname === "/" ? "/en" : `/en${pathname}`;
}

export function portalHref(locale: Locale | string, role: string, section?: string): string {
  const home = role === "ADMIN" ? "/admin" : role === "TEACHER" ? "/teacher" : "/student";
  return href(locale, section ? `${home}/${section}` : home);
}
