import { cookies } from "next/headers";
import { ThemeToggleForm, type ThemeToggleVariant } from "@/components/ThemeToggleForm";
import { readTheme, THEME_COOKIE } from "@/lib/theme";

// The site's light/dark switch, in the site header and the character
// window: one "Dark theme" toggle button (aria-pressed; the panel's has
// its own name) in a form posting to /theme (app/theme/route.ts). This
// reads the saved choice so the first render is already right, with or
// without JavaScript; ThemeToggleForm does the rest.
export async function ThemeToggle({ variant }: { variant: ThemeToggleVariant }) {
  const saved = readTheme((await cookies()).get(THEME_COOKIE)?.value);
  return <ThemeToggleForm variant={variant} saved={saved} />;
}
