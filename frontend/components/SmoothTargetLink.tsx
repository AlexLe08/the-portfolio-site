"use client";

import Link from "next/link";
import type { ComponentProps, MouseEvent } from "react";

// A same-page link that changes the query and scrolls to its #target, like
// a stack filter's "/?stack=React#projects". Next scrolls to the target
// itself, but with no smooth scrolling, since the query changed (see
// data-scroll-behavior in app/layout.tsx). So this one navigates without
// Next's scroll and glides to the target on the click instead: the target
// is already on the page, above the list the filter changes, so where it
// sits doesn't move while the new list loads.
export function SmoothTargetLink({ onClick, ...props }: ComponentProps<typeof Link> & { href: string }) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    // A modified click (new tab or window) isn't a navigation here.
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    const id = props.href.split("#")[1];
    const target = id ? document.getElementById(decodeURIComponent(id)) : null;
    if (!target) return;
    // html's scroll-behavior decides: smooth, or instant under
    // prefers-reduced-motion (globals.css).
    target.scrollIntoView();
    // Like Next's own hash scroll: the target takes focus, without a
    // second jump.
    target.focus({ preventScroll: true });
  }

  return <Link {...props} scroll={false} onClick={handleClick} />;
}
