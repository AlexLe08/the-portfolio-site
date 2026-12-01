import { NextResponse, type NextRequest } from "next/server";
import { isSameSite, readTheme, THEME_COOKIE, THEME_COOKIE_MAX_AGE, themeReturnUrl } from "@/lib/theme";

// POST /theme: the theme toggle's form (components/ThemeToggleForm.tsx)
// saves the visitor's light/dark choice here. Public on purpose: it only
// sets this visitor's own preference.
//
// A route handler rather than a Server Action, so saving the choice
// re-renders nothing. An action that sets a cookie re-renders the page, so
// on an admin page the toggle waited for a sleeping backend, and actions
// run one at a time, so a Save pressed after it waited too. With
// JavaScript the form applies the theme itself and posts here with fetch;
// without, the browser posts and follows the 303 back to the page (a GET,
// so reloading it doesn't ask to resubmit the form).
export async function POST(request: NextRequest) {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  // Another site's form can't change the setting; browsers send Origin on
  // every POST, and Server Actions refuse the same way.
  const origin = request.headers.get("origin");
  if (origin !== null && !isSameSite(origin, host)) {
    return new NextResponse(null, { status: 403 });
  }

  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: themeReturnUrl(request.headers.get("referer"), host) },
  });
  const form = await request.formData().catch(() => null);
  const theme = readTheme(form?.get("theme"));
  // A value no button sends: leave the setting as it is.
  if (theme) {
    response.cookies.set(THEME_COOKIE, theme, {
      // Not httpOnly: app/global-error.tsx reads it in the browser.
      httpOnly: false,
      // Plain http on localhost; Vercel (previews included) is always https.
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: THEME_COOKIE_MAX_AGE,
    });
  }
  return response;
}
