"use client";

import { animate } from "motion/mini";
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { motionAllowed } from "./motion";
import { PHOTOS } from "./photos";
import { EDGE } from "./styles";

export const SLIDE_MS = 3000;

export const HERO_PHOTOS = [
  PHOTOS.console,
  PHOTOS.doctor,
  PHOTOS.probe,
  PHOTOS.room,
];

/** Full-screen photos behind `children`. The photo changes every 3 seconds and its thumbnail is
 *  raised; a click picks one. It holds still while the pointer or keyboard focus is on the
 *  thumbnails, when the visitor asks for reduced motion, and until the next photo has loaded. */
export function HeroSlideshow({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  // The other full-screen photos wait for the first one, so they do not slow it down.
  const [firstSettled, setFirstSettled] = useState(false);
  const loaded = useRef(new Set<number>());
  const photos = useRef<(HTMLImageElement | null)[]>([]);

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const next = (current + 1) % HERO_PHOTOS.length;
    const timer = setInterval(() => {
      if (loaded.current.has(next)) setCurrent(next);
    }, SLIDE_MS);
    return () => clearInterval(timer);
  }, [current, paused]);

  // The photo on screen drifts closer. It runs longer than its turn, so it still moves while fading out.
  useEffect(() => {
    const photo = photos.current[current];
    if (!photo || !motionAllowed()) return;
    const stillFading = photo.style.transform !== "" && Number(getComputedStyle(photo).opacity) > 0.05;
    if (stillFading) return; // picked again before it was gone: starting over would make it jump
    photo.style.transform = "scale(1)";
    animate(photo, { transform: ["scale(1)", "scale(1.05)"] }, { duration: 7, ease: "linear" });
  }, [current]);

  return (
    <section className="relative h-svh min-h-[640px] overflow-hidden bg-landing-ink text-white">
      {HERO_PHOTOS.map((photo, i) => (firstSettled || i === 0 || i === current) && (
        <Image key={photo.src} ref={(el) => { photos.current[i] = el; }} data-slot="hero-photo" src={photo} placeholder="blur" alt="" fill sizes="max(100vw, 150vh)" preload={i === 0}
          loading={i === 0 ? undefined : "eager"} onLoad={() => { loaded.current.add(i); if (i === 0) setFirstSettled(true); }}
          onError={i === 0 ? () => setFirstSettled(true) : undefined}
          // The old photo waits a little before it fades, so the dark background never shows through.
          className={cn("object-cover transition-opacity duration-[1200ms] ease-in-out motion-reduce:transition-none",
            i === current ? "opacity-100" : "opacity-0 delay-[400ms]")} />
      ))}
      {/* Keeps white text readable on every photo. */}
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,rgb(8_30_44/.62),rgb(8_30_44/0)_68%),linear-gradient(180deg,rgb(8_30_44/.78),rgb(8_30_44/.08)_26%,rgb(8_30_44/.12)_45%,rgb(8_30_44/.86))]" />
      <div className={cn("absolute inset-x-0 bottom-[clamp(40px,8vh,84px)] grid items-end gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1fr)_auto]", EDGE)}>
        {children}
        <div role="group" aria-label="Chọn ảnh nền" className="flex gap-2.5"
          onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}
          onFocus={(e) => { if (e.target.matches(":focus-visible")) setPaused(true); }}
          onBlur={() => setPaused(false)}>
          {HERO_PHOTOS.map((photo, i) => (
            <button key={photo.src} type="button" aria-label={`Ảnh ${i + 1}`} aria-pressed={i === current}
              onClick={() => setCurrent(i)}
              className={cn(
                "relative h-20 w-[62px] overflow-hidden rounded-[10px] outline-none transition duration-500 ease-[cubic-bezier(.22,1,.36,1)] focus-visible:ring-3 focus-visible:ring-action-soft motion-reduce:transition-none lg:h-[138px] lg:w-[104px]",
                i === current ? "-translate-y-3 ring-3 ring-white" : "opacity-70 hover:opacity-100",
              )}>
              <Image src={photo} placeholder="blur" alt="" fill sizes="210px" className="object-cover" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
