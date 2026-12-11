"use client";

import { useEffect, useState, type RefObject } from "react";

/** Run decorative animation only while its section and browser tab are visible. */
export function useAnimationActive<T extends Element>(ref: RefObject<T | null>) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let visible = !("IntersectionObserver" in window);
    const update = () => setActive(visible && !document.hidden);
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }) : null;
    observer?.observe(element);
    document.addEventListener("visibilitychange", update);
    update();
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [ref]);
  return active;
}
