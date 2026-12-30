/** Older demo databases contain a reserved, non-routable meeting host. */
export function isMeetingLink(value: unknown): value is string {
  if (typeof value !== "string" || !URL.canParse(value)) return false;
  const url = new URL(value);
  return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !/\.invalid\.?$/i.test(url.hostname);
}
