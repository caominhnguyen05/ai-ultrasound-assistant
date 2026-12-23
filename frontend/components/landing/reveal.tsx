"use client";

import { inView } from "motion";
import { animate } from "motion/mini";
import { useEffect, useRef, type ReactNode } from "react";

import { EASE, motionAllowed } from "./motion";

const KINDS = {
  /** Text and cards: fade in while rising. */
  rise: { from: "translateY(36px)", to: "translateY(0px)", fade: true, duration: 1.1 },
  /** A strip that can be dragged: comes from the side it continues to. */
  slide: { from: "translateX(60px)", to: "translateX(0px)", fade: true, duration: 1.3 },
  /** A photo in a frame: always visible, eases back to its own size. */
  settle: { from: "scale(1.05)", to: "scale(1)", fade: false, duration: 2 },
};

/** Moves its content into place, once, as it scrolls into view; `order` spaces out blocks that
 *  arrive together. Inside a `data-reveal-group` all blocks start when most of the group is on
 *  screen. The markup itself is the finished state, which is what a visitor gets without scripts,
 *  with reduced motion, or when the block is on screen from the start. */
export function Reveal({ kind = "rise", order = 0, className, children }: {
  kind?: keyof typeof KINDS; order?: number; className?: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !motionAllowed()) return;
    const group = el.closest("[data-reveal-group]");
    const watched = group ?? el;
    if (watched.getBoundingClientRect().top < window.innerHeight) return;

    const { from, to, fade, duration } = KINDS[kind];
    el.style.transform = from;
    if (fade) el.style.opacity = "0";
    let entrance: { cancel: () => void } | undefined;
    const stopWatching = inView(watched, () => {
      entrance = animate(el, { transform: [from, to], ...(fade && { opacity: [0, 1] }) },
        { duration, delay: order * 0.18, ease: EASE });
    }, group ? { amount: 0.6 } : { margin: "0px 0px -12% 0px" });
    return () => {
      stopWatching();
      entrance?.cancel();
      el.style.transform = "";
      el.style.opacity = "";
    };
  }, [kind, order]);
  return <div ref={ref} className={className}>{children}</div>;
}
