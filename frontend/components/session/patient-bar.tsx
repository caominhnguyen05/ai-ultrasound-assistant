"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// The bar sits 24px below the app header and sticks 8px below it, so it is stuck past 8px of scroll.
const STUCK_AFTER = 8;

function subscribeScroll(notify: () => void) {
  window.addEventListener("scroll", notify, { passive: true });
  return () => window.removeEventListener("scroll", notify);
}

/** Patient name and actions, pinned under the app header. Plain text at the top of the page, a
 *  floating box once scrolled. Padding and negative margins are equal in both states, so nothing
 *  moves when the box appears. */
export function PatientBar({ children, onHeight }: {
  children: React.ReactNode;
  onHeight?: (height: number) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const floating = useSyncExternalStore(subscribeScroll, () => window.scrollY > STUCK_AFTER, () => false);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const bar = ref.current;
    if (!bar || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setHeight(bar.offsetHeight));
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (height) onHeight?.(height);
  }, [height, onHeight]);

  return (
    <header
      ref={ref}
      data-floating={floating || undefined}
      className={`sticky top-[calc(var(--app-header-h)+0.5rem)] z-20 -mx-3 -my-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border px-3 py-2 motion-safe:transition-colors ${
        // The strip above the box is filled so scrolled text does not show between it and the header.
        floating
          ? "border-border bg-[#f5f7f8] shadow-sm before:absolute before:inset-x-0 before:bottom-full before:h-2.5 before:bg-background"
          : "border-transparent"}`}
    >
      {children}
    </header>
  );
}
