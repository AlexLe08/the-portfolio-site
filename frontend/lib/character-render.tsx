import Image from "next/image";
import Link from "next/link";
import type { Portrait } from "@solution-nine/wol-character-panel";
import type { LinkRendererProps } from "@solution-nine/wol-character-panel/react";
import { SmoothTargetLink } from "@/components/SmoothTargetLink";

// How the framework-neutral character sheet renders on this site: <Link>
// for client-side navigation, next/image (through the Cloudinary loader)
// for the portrait.

// A job or tab change stays on the same page, so it keeps the scroll
// position, and so does a param action without a #target. A param action
// with one (a stack filter's #projects) glides there: Next's own scroll
// would jump, since the query changes. A "page" link goes to another path
// and scrolls to its top.
export function renderLink({ intent, ...props }: LinkRendererProps) {
  if (intent === "param" && props.href.includes("#")) return <SmoothTargetLink {...props} />;
  const keepScroll = intent === "job" || intent === "tab" || intent === "param";
  return <Link {...props} scroll={keepScroll ? false : undefined} />;
}

export function renderPortrait(portrait: Portrait) {
  return <Image src={portrait.src} alt={portrait.alt} fill sizes="15rem" priority />;
}
