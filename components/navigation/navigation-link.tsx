"use client";

import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, type ComponentProps } from "react";
import { useNavigationFeedback } from "./navigation-feedback";

// onNavigate only runs for a real client-side navigation. Next still owns
// prefetching, modified clicks, downloads and external links. Keeping the
// transition at the root also survives a dropdown closing and unmounting a link.
export default function NavigationLink({ children, ref, onNavigate, ...props }: ComponentProps<typeof NextLink>) {
  const anchor = useRef<HTMLAnchorElement>(null);
  const router = useRouter();
  const feedback = useNavigationFeedback();
  const controlId = useId();
  const pending = feedback?.pending && feedback.activeControl === controlId;
  return <NextLink {...props} ref={node => {
    anchor.current = node;
    if (typeof ref === "function") return ref(node);
    if (ref) ref.current = node;
  }} data-navigation-link="" data-navigation-pending={pending || undefined} aria-busy={pending || props["aria-busy"]} onNavigate={event => {
    let cancelled = false;
    onNavigate?.({ preventDefault: () => { cancelled = true; event.preventDefault(); } });
    if (cancelled || !feedback || !anchor.current) return;
    event.preventDefault();
    // Read the rendered URL so object hrefs, query strings and hashes use the
    // same resolved destination as the actual anchor.
    const url = new URL(anchor.current.href);
    const destination = `${url.pathname}${url.search}${url.hash}`;
    // Re-selecting the current tab (for example Home after visiting Categories)
    // only needs to return to the top, without another route request or loader.
    if (!feedback.pending && typeof window !== "undefined" && props.scroll !== false && !url.hash
      && url.pathname === window.location.pathname && url.search === window.location.search) {
      window.history.replaceState(null, "", destination);
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      return;
    }
    feedback.startNavigation(scroll => {
      if (props.replace) router.replace(destination, { scroll });
      else router.push(destination, { scroll });
    }, controlId, { href: destination, scroll: props.scroll });
  }}>{children}</NextLink>;
}
