"use client";

import { ChevronDown } from "lucide-react";
import { animate } from "motion/mini";
import { useRef, type MouseEvent } from "react";

import { EASE, motionAllowed } from "./motion";

/** A question that unfolds. It is an ordinary <details>, so it also works without this script;
 *  while closing it stays open until the answer has folded away. */
export function FaqItem({ question, answer }: { question: string; answer: string }) {
  const box = useRef<HTMLDetailsElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const latest = useRef(0);

  const toggle = (event: MouseEvent) => {
    const details = box.current;
    const el = body.current;
    if (!details || !el || !motionAllowed()) return; // the browser toggles it
    event.preventDefault();
    const opening = !details.open || "closing" in details.dataset;
    const from = details.open ? el.offsetHeight : 0;
    if (!details.open) el.style.opacity = "0";
    details.open = true;
    if (opening) delete details.dataset.closing;
    else details.dataset.closing = "";

    const run = ++latest.current;
    animate(el, { height: [from, opening ? el.scrollHeight : 0], opacity: opening ? 1 : 0 },
      { duration: opening ? 0.45 : 0.32, ease: EASE },
    ).then(() => {
      if (run !== latest.current) return; // pressed again meanwhile
      if (!opening) {
        details.open = false;
        delete details.dataset.closing;
      }
      el.style.height = "";
      el.style.opacity = "";
    });
  };

  return (
    <details ref={box} className="group border-t border-[#d3e0e6]">
      <summary onClick={toggle}
        className="flex scroll-mt-24 cursor-pointer list-none items-start justify-between gap-6 rounded-sm py-6 text-lg/snug font-semibold outline-none transition-colors duration-200 hover:text-landing-accent focus-visible:ring-3 focus-visible:ring-action/40 [&::-webkit-details-marker]:hidden">
        {question}
        <ChevronDown aria-hidden className="mt-0.5 size-5 shrink-0 text-landing-accent transition-transform duration-300 group-open:rotate-180 group-data-closing:rotate-0 motion-reduce:transition-none" />
      </summary>
      <div ref={body} className="overflow-hidden">
        <p className="max-w-[44em] pr-10 pb-7 text-landing-muted">{answer}</p>
      </div>
    </details>
  );
}
