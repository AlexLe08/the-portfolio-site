// The site's light/dark setting. One cookie, set by POST /theme
// (app/theme/route.ts) and read by the root layout into
// <html data-theme>. With no cookie the attribute is left off and
// globals.css follows the device's prefers-color-scheme, so a first visit
// needs no JavaScript and never flashes the wrong theme.

export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_COOKIE = "theme";

// Where the toggle's form posts (app/theme/route.ts).
export const THEME_ROUTE = "/theme";

// A year: long enough to feel remembered, and the browser renews it on
// every toggle.
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// The cookie's value, or a form field's, as a theme. Anything else (a
// missing cookie, an old or hand-edited value) is no choice, so the page
// follows the device.
export function readTheme(value: unknown): Theme | undefined {
  return THEMES.find((theme) => theme === value);
}

// The saved theme in a Cookie string, for browser code: app/global-error.tsx
// reads document.cookie, since it draws its own <html> without the root
// layout. That's why the cookie isn't httpOnly; it's only a preference.
export function themeFromCookieString(cookieString: string): Theme | undefined {
  for (const part of cookieString.split(";")) {
    const eq = part.indexOf("=");
    if (eq !== -1 && part.slice(0, eq).trim() === THEME_COOKIE) {
      return readTheme(part.slice(eq + 1).trim());
    }
  }
  return undefined;
}

// The hosts a request may call this site by, as Next's Server Action
// origin check reads them: the first x-forwarded-host entry (the one a
// proxy chain's first hop set) and the Host header.
export function requestHosts(headers: Headers): string[] {
  const forwarded = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  return [forwarded, headers.get("host")?.trim()].filter((host): host is string => Boolean(host));
}

// Whether a URL (an Origin or Referer header) is on this site: its host is
// one of the request's own (requestHosts). A malformed URL isn't.
export function isSameSite(url: string, hosts: string[]): boolean {
  try {
    return hosts.includes(new URL(url).host);
  } catch {
    return false;
  }
}

// Where a form post without JavaScript goes back to: the page the toggle
// was on (the Referer), as an absolute URL without its #fragment, when
// it's on this site; else the home page. Absolute because a bare path
// could start with // and leave the site.
export function themeReturnUrl(referer: string | null, hosts: string[]): string {
  if (!referer || !isSameSite(referer, hosts)) return "/";
  const url = new URL(referer);
  url.hash = "";
  return url.href;
}
