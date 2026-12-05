import type { Metadata } from "next";
import { cookies } from "next/headers";
import localFont from "next/font/local";
import { SiteHeader } from "@/components/SiteHeader";
import { FALLBACK_CONTENT } from "@/lib/content";
import { readTheme, THEME_COOKIE } from "@/lib/theme";
import "./globals.css";

// IBM Plex, self-hosted: the latin subset in app/fonts/ (from Fontsource,
// the same files Google Fonts serves; OFL, licenses beside them), so a
// build never downloads fonts. next/font/google did, and a failed download
// broke a Vercel build. Plex Sans carries all text; Plex Mono is only for
// literal identifiers (see globals.css). next/font only takes literal
// options, so each weight's file is written out.
const plexSans = localFont({
  variable: "--font-sans",
  src: [
    { path: "./fonts/ibm-plex-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
});

const plexMono = localFont({
  variable: "--font-mono",
  src: [
    { path: "./fonts/ibm-plex-mono-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-mono-latin-500-normal.woff2", weight: "500", style: "normal" },
  ],
});

// Pages set only their own title ("Contact"); the template adds the name.
// The description is the built-in copy: the home page replaces it with the
// stored value, but reading /content here would hold up every route.
export const metadata: Metadata = {
  title: { default: "Alexander Le — Portfolio", template: "%s — Alexander Le" },
  description: FALLBACK_CONTENT["site.description"],
};

// The theme cookie (lib/theme.ts) goes on <html> here, so the first byte
// of every page is already in the right theme. No cookie, no attribute:
// globals.css follows the device's setting. Reading a cookie makes every
// route render per request, which they all already do.
export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = readTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html
      lang="en"
      className={`${plexSans.variable} ${plexMono.variable}`}
      data-theme={theme}
      // globals.css scrolls smoothly; this has Next skip that for route
      // changes, so only in-page jumps glide.
      data-scroll-behavior="smooth"
    >
      <body>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}