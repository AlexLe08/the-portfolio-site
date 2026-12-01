"use client"; // Error boundaries must be client components.

import * as Sentry from "@sentry/nextjs";
import { useEffect, useSyncExternalStore } from "react";
import { ErrorNotice } from "@/components/ErrorNotice";
import { themeFromCookieString } from "@/lib/theme";
import "./globals.css";

// Shown when the root layout itself fails, so it replaces the whole page
// and needs its own <html>, <body>, styles, and <title> (no metadata
// exports here). Other errors are caught closer to where they happen
// (app/error.tsx, app/admin/error.tsx). Server errors are
// already reported by onRequestError in instrumentation.ts; this reports
// errors thrown in the browser.
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  // The saved theme, as the root layout would set it. Read from the
  // cookie in the browser (the layout that reads it on the server is what
  // failed); before that, as on the server, the device's setting applies.
  const theme = useSyncExternalStore(
    subscribeToNothing,
    () => themeFromCookieString(document.cookie),
    () => undefined,
  );

  return (
    <html lang="en" data-theme={theme}>
      <body>
        <title>Something went wrong</title>
        <ErrorNotice message="Something went wrong loading this page. It has been reported." retry={retry} />
      </body>
    </html>
  );
}

// The cookie only changes through the toggle, which this page doesn't show.
function subscribeToNothing() {
  return () => {};
}
