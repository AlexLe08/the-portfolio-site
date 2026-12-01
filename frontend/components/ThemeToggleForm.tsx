"use client";

import { useLayoutEffect, useRef, useSyncExternalStore, type FormEvent } from "react";
import { readTheme, THEME_ROUTE, type Theme } from "@/lib/theme";

export type ThemeToggleVariant = "header" | "panel";

type Props = {
  // "header": a text button in the site header. "panel": a square
  // icon button for the character window's gearSetEnd, in the package's
  // cs__gear-button look.
  variant: ThemeToggleVariant;
  // The cookie's theme when the server rendered the page, if any.
  saved: Theme | undefined;
};

// The theme toggle's form (see ThemeToggle.tsx). Without JavaScript it's a
// plain form posting to /theme. With it, a press sets <html data-theme> at
// once and saves in the background, so nothing waits for a re-render.
//
// Both toggles on a page (header and character window) read the theme
// from <html data-theme>, so a press on either updates the other.
//
// With a theme known it draws the one button for that theme; a press
// keeps that element, so focus stays on it and aria-pressed changes in
// place. With no saved choice it draws the button in both states and
// globals.css hides the one that doesn't match prefers-color-scheme
// (data-theme-when); after a press the light state is the one left, so
// focus is moved to it if the press had it.
export function ThemeToggleForm({ variant, saved }: Props) {
  const theme = useSyncExternalStore(subscribe, readDocumentTheme, () => saved);
  const formRef = useRef<HTMLFormElement>(null);
  const refocus = useRef(false);

  useLayoutEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    formRef.current?.querySelector("button")?.focus();
  }, [theme]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const next = readTheme(submitter?.value);
    if (!next) return;
    const root = document.documentElement;
    const previous = root.getAttribute("data-theme");
    // Safari doesn't focus a clicked button, so only a keyboard press (or a
    // browser that does) gets focus back.
    refocus.current = event.currentTarget.contains(document.activeElement);
    root.setAttribute("data-theme", next);

    // After any save still on its way, so two quick presses (on either
    // toggle) reach the server in order and the last one wins.
    const saving = saves.then(() => save(next));
    saves = saving.then(
      () => undefined,
      () => undefined,
    );
    if (await saving) return;
    // Not saved: show the saved theme again, unless another press has
    // changed it since.
    if (root.getAttribute("data-theme") !== next) return;
    if (previous === null) root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", previous);
  }

  return (
    <form
      ref={formRef}
      action={THEME_ROUTE}
      method="post"
      onSubmit={onSubmit}
      className={`theme-toggle theme-toggle--${variant}`}
    >
      <ToggleButton variant={variant} showsIn={theme ?? "light"} />
      {!theme && <ToggleButton variant={variant} showsIn="dark" />}
    </form>
  );
}

// The saves still on their way, one after another, shared by every toggle
// on the page.
let saves: Promise<void> = Promise.resolve();

// Saves the theme through /theme; whether it was saved.
async function save(theme: Theme): Promise<boolean> {
  const body = new FormData();
  body.set("theme", theme);
  try {
    const response = await fetch(THEME_ROUTE, {
      method: "POST",
      body,
      // The route answers the no-JavaScript form with a redirect; not
      // following it skips loading the page again.
      redirect: "manual",
      // Finishes even if the page is left right after the press.
      keepalive: true,
    });
    return response.type === "opaqueredirect" || response.ok;
  } catch {
    // Offline or unreachable.
    return false;
  }
}

// <html data-theme> as the store: set by the root layout from the cookie,
// then by any toggle's press.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

function readDocumentTheme(): Theme | undefined {
  return readTheme(document.documentElement.getAttribute("data-theme"));
}

function ToggleButton({ variant, showsIn }: { variant: ThemeToggleVariant; showsIn: Theme }) {
  const dark = showsIn === "dark";
  return (
    <button
      type="submit"
      name="theme"
      value={dark ? "light" : "dark"}
      aria-pressed={dark}
      data-theme-when={showsIn}
      className={variant === "panel" ? "cs__gear-button theme-toggle__button" : "theme-toggle__button"}
    >
      {variant === "panel" ? (
        <>
          <MoonIcon />
          <span className="cs-visually-hidden">{PANEL_NAME}</span>
        </>
      ) : (
        "Dark theme"
      )}
    </button>
  );
}

// The panel button's accessible name. It differs from the header's
// "Dark theme" so a screen reader's list of buttons doesn't hold the same
// name twice; both still switch the whole site.
const PANEL_NAME = "Dark theme (character window)";

// Sized by the package's .cs__gear-button .cs-icon rule.
function MoonIcon() {
  return (
    <svg className="cs-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}
