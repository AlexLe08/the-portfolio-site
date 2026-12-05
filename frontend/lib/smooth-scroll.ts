// A timed glide to an in-page target, for the home page's jumps (the
// character sheet's #anchor slots and its stack filters). CSS
// scroll-behavior: smooth has no duration: browsers glide in about 300ms,
// which reads as a jump on a long page. Used only from client code
// (components/SmoothTargetLink.tsx, components/AnchorGlide.tsx).

// How long a glide over this many pixels takes: longer for longer trips,
// so a short hop doesn't crawl and a long one doesn't blur, within
// 500ms to 1s.
export function glideDuration(distance: number): number {
  return Math.min(1000, 500 + Math.abs(distance) * 0.35);
}

// Ease in and out, so the glide starts and lands gently. t runs 0 to 1.
export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

// Where the window should stop for a target, the way the browser's own
// hash scroll decides: the target's top less its scroll-margin-top and
// html's scroll-padding-top, within the page's scrollable range.
export function scrollTargetY({
  elementTop,
  scrollY,
  scrollMargin,
  scrollPadding,
  maxScroll,
}: {
  // The target's top relative to the window (getBoundingClientRect().top).
  elementTop: number;
  scrollY: number;
  scrollMargin: number;
  scrollPadding: number;
  maxScroll: number;
}): number {
  const y = elementTop + scrollY - scrollMargin - scrollPadding;
  return Math.round(Math.min(Math.max(y, 0), Math.max(maxScroll, 0)));
}

// The element an href's #fragment names, or null: no fragment, nothing
// with that id, or a malformed escape ("#%E0", which decodeURIComponent
// throws on), which is left to the browser's own jump.
export function hashTarget(href: string): HTMLElement | null {
  const hash = href.split("#")[1];
  if (!hash) return null;
  try {
    return document.getElementById(decodeURIComponent(hash));
  } catch {
    return null;
  }
}

// The glide running now, so a second click replaces it instead of the two
// fighting over the scroll position.
let cancelCurrent: (() => void) | null = null;

// Scrolls the window to target over glideDuration(), or at once under
// prefers-reduced-motion. Stops where it is if the visitor scrolls, taps,
// or presses a key on the way.
export function glideTo(target: Element): void {
  cancelCurrent?.();
  const html = document.documentElement;
  const to = scrollTargetY({
    elementTop: target.getBoundingClientRect().top,
    scrollY: window.scrollY,
    // Computed lengths are in pixels (50vh comes back resolved).
    scrollMargin: parseFloat(getComputedStyle(target).scrollMarginTop) || 0,
    scrollPadding: parseFloat(getComputedStyle(html).scrollPaddingTop) || 0,
    maxScroll: html.scrollHeight - window.innerHeight,
  });
  const from = window.scrollY;
  const distance = to - from;
  if (distance === 0) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.scrollTo({ top: to, behavior: "instant" });
    return;
  }

  const duration = glideDuration(distance);
  let start: number | null = null;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const type of INTERRUPTS) window.removeEventListener(type, stop);
    if (cancelCurrent === stop) cancelCurrent = null;
  };
  const step = (now: number) => {
    start ??= now;
    const t = Math.min((now - start) / duration, 1);
    // "instant", so a stylesheet's scroll-behavior can't smooth each step.
    window.scrollTo({ top: from + distance * easeInOutCubic(t), behavior: "instant" });
    if (t < 1) frame = requestAnimationFrame(step);
    else stop();
  };
  for (const type of INTERRUPTS) window.addEventListener(type, stop, { passive: true });
  cancelCurrent = stop;
  frame = requestAnimationFrame(step);
}

const INTERRUPTS = ["wheel", "touchstart", "keydown"] as const;
