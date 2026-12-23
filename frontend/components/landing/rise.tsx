"use client";

import { animate } from "motion/mini";
import { useEffect, useRef, type ReactNode, type Ref } from "react";

import { cn } from "@/lib/utils";

import { EASE, motionAllowed } from "./motion";

/** A line that rises into place when the page opens, `order` after the lines before it. The hidden
 *  start is the `landing-rise` class, which shows the line by itself if this script never runs. */
export function Rise({ as: Tag = "div", order = 0, className, children }: {
  as?: "div" | "p" | "span"; order?: number; className?: string; children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    // Already shown by the class after a slow load: do not hide it again.
    if (!el || !motionAllowed() || getComputedStyle(el).opacity !== "0") return;
    const entrance = animate(el, { opacity: [0, 1], transform: ["translateY(24px)", "translateY(0px)"] },
      { duration: 0.9, delay: 0.1 + order * 0.11, ease: EASE });
    return () => entrance.cancel();
  }, [order]);
  return <Tag ref={ref as Ref<never>} className={cn("landing-rise", className)}>{children}</Tag>;
}
