"use client";

import { useEffect } from "react";
import { glideTo, hashTarget } from "@/lib/smooth-scroll";

// Glides same-page "#id" links to their target (lib/smooth-scroll.ts)
// instead of the browser's jump. The character sheet renders its anchor
// slots as plain <a href="#summary">, which no renderLink sees, so this
// listens on the document. Renders nothing; without JavaScript the links
// still jump.
export function AnchorGlide() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      // A modified click (new tab or window) isn't a jump here.
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      const href = link?.getAttribute("href");
      if (!href?.startsWith("#")) return;
      const target = hashTarget(href);
      if (!target) return;
      event.preventDefault();
      // The hash still lands in the address bar and history, as the jump's
      // would (Next's router keeps in step with pushState).
      if (location.hash !== href) history.pushState(null, "", href);
      glideTo(target);
      // Tab carries on from here, as after the browser's jump. HomeView's
      // section rules have tabIndex -1 so they can take it.
      target.focus({ preventScroll: true });
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
