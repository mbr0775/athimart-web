"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import LoadingMark from "./loading-mark";
import styles from "./navigation-feedback.module.css";

type NavigationOptions = { href: string; scroll?: boolean };

const NavigationContext = createContext<{
  startNavigation: (action: (scroll?: boolean) => void, controlId?: string, options?: NavigationOptions) => void;
  pending: boolean;
  activeControl: string | null;
} | null>(null);

export function NavigationFeedbackProvider({ children }: { children: ReactNode }) {
  const [pending, startTransition] = useTransition();
  const [activeControl, setActiveControl] = useState<string | null>(null);
  const resetScroll = useRef(false);
  const startNavigation = useCallback((action: (scroll?: boolean) => void, controlId?: string, options?: NavigationOptions) => {
    const destination = options && new URL(options.href, window.location.href);
    resetScroll.current = !!destination && options?.scroll !== false && !destination.hash
      && destination.origin === window.location.origin && destination.pathname !== window.location.pathname;
    setActiveControl(controlId ?? null);
    // Own the scroll for page changes so Next cannot choose a temporary loading
    // element (or the footer) as its target. Hashes and filters keep Next's rules.
    startTransition(() => action(resetScroll.current ? false : options?.scroll));
  }, [startTransition]);

  useLayoutEffect(() => {
    if (!resetScroll.current) return;
    // Run before paint both when loading begins and when the page is ready.
    // Instant scrolling also overrides the site's smooth anchor scrolling.
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    if (!pending) resetScroll.current = false;
  }, [pending, activeControl]);
  const value = useMemo(() => ({ startNavigation, pending, activeControl }), [startNavigation, pending, activeControl]);

  return (
    <NavigationContext.Provider value={value}>
      {children}
      <div className={styles.progress} data-navigation-progress hidden={!pending} aria-hidden="true"><span /></div>
      <div className={styles.notice} hidden={!pending} aria-hidden="true">
        <LoadingMark compact />
        <div className={styles.copy}><p>Opening your page<span className={styles.dots}><i /><i /><i /></span></p><span>Something good is on its way.</span></div>
      </div>
      <span className="sr-only" role="status" aria-live="polite">{pending ? "Opening page…" : ""}</span>
    </NavigationContext.Provider>
  );
}

export function useNavigationFeedback() {
  return useContext(NavigationContext);
}

// Keep Next's routing behavior, including explicit scroll options and redirects. React
// owns completion/cancellation; there are no estimated progress timers.
export function useNavigationRouter() {
  const router = useRouter();
  const feedback = useNavigationFeedback();
  return useMemo(() => ({
    ...router,
    push: (...args: Parameters<typeof router.push>) => {
      if (feedback) feedback.startNavigation(scroll => router.push(args[0], { ...args[1], scroll }), undefined, { href: args[0], scroll: args[1]?.scroll });
      else router.push(...args);
    },
    replace: (...args: Parameters<typeof router.replace>) => {
      if (feedback) feedback.startNavigation(scroll => router.replace(args[0], { ...args[1], scroll }), undefined, { href: args[0], scroll: args[1]?.scroll });
      else router.replace(...args);
    },
  }), [router, feedback]);
}
