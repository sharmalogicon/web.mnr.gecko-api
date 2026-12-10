export const LANDING = "/dashboard";

/** `?next=` after sign-in: a path of this app, or the landing page. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !/^\/(?![/\\])/.test(next)) return LANDING;
  // Browsers strip tabs and newlines from a URL: "/<tab>/evil" would become "//evil".
  if (Array.from(next).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) return LANDING;
  const base = "https://app.invalid";
  try {
    const url = new URL(next, base);
    // "/.//evil" normalises to "//evil".
    if (url.origin !== base || url.pathname.startsWith("//")) return LANDING;
    if (["/", "/login", "/forgot-password"].includes(url.pathname)) return LANDING;
    return url.pathname + url.search + url.hash;
  } catch {
    return LANDING;
  }
}
