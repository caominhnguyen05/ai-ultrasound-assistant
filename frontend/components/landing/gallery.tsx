"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useRef, type KeyboardEvent, type PointerEvent } from "react";

import { cn } from "@/lib/utils";

import { Reveal } from "./reveal";
import { DISPLAY, EDGE } from "./styles";

/** `screen`: a capture of the app with synthetic data. The others are photos. */
const ITEMS = [
  { src: "/landing/console.jpg", alt: "Bác sĩ thao tác trên máy siêu âm", caption: "Đo trên máy như thường lệ" },
  { src: "/landing/recording.webp", alt: "Màn hình đang ghi âm", caption: "Ghi âm từng câu ngắn", screen: true },
  { src: "/landing/doctor.jpg", alt: "Bác sĩ ngồi trước máy siêu âm", caption: "Mắt không rời màn hình siêu âm" },
  { src: "/landing/values.webp", alt: "Bảng thông số trong ứng dụng", caption: "Thông số được điền theo lời đọc", screen: true },
  { src: "/landing/assess.webp", alt: "Phần đánh giá cấu trúc và chức năng tim", caption: "Đánh giá van và buồng tim", screen: true },
  { src: "/landing/chambers.jpg", alt: "Mô hình cắt ngang các buồng tim", caption: "Đủ các mục của phiếu siêu âm tim" },
  { src: "/landing/history.webp", alt: "Lịch sử phiên", caption: "Mở lại phiên cũ bất cứ lúc nào", screen: true },
];

const ARROW = "grid size-[52px] place-items-center rounded-full border-[1.5px] border-[#c5d0e4] bg-white text-landing-ink outline-none transition-[background-color,border-color,color,scale] duration-200 active:scale-95 hover:border-action hover:bg-action hover:text-white focus-visible:ring-3 focus-visible:ring-action/40";

/** A strip of pictures: swipe on touch, drag with the mouse, the arrow buttons or the arrow keys. */
export function Gallery() {
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);

  const offsets = () => {
    const items = Array.from(rail.current?.children ?? []) as HTMLElement[];
    return items.map((item) => item.offsetLeft - items[0].offsetLeft);
  };
  const nearest = (left: number) => {
    const all = offsets();
    return all.reduce((best, x, i) => (Math.abs(x - left) < Math.abs(all[best] - left) ? i : best), 0);
  };
  const behavior = (): ScrollBehavior =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  const move = (step: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    const all = offsets();
    const target = Math.min(all.length - 1, Math.max(0, nearest(el.scrollLeft) + step));
    el.scrollTo({ left: all[target], behavior: behavior() });
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return; // touch scrolls natively
    drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.dataset.dragging = "";
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current) e.currentTarget.scrollLeft = drag.current.left - (e.clientX - drag.current.x);
  };
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    const el = e.currentTarget;
    delete el.dataset.dragging;
    el.scrollTo({ left: offsets()[nearest(el.scrollLeft)], behavior: behavior() });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    move(e.key === "ArrowRight" ? 1 : -1);
  };

  return (
    <section className="overflow-x-clip py-[clamp(80px,9vw,130px)]">
      <div className={cn("flex items-end justify-between gap-8 pb-11", EDGE)}>
        <Reveal>
          <h2 className={cn(DISPLAY, "text-[clamp(36px,4.2vw,68px)] leading-[1.13]")}>Từ đầu dò đến phiếu kết quả</h2>
          <p className="mt-4 text-[19px] text-landing-muted">Kéo ngang để xem một ca đi qua ứng dụng.</p>
        </Reveal>
        <div className="hidden shrink-0 gap-2 md:flex">
          <button type="button" aria-label="Ảnh trước" className={ARROW} onClick={() => move(-1)}><ChevronLeft aria-hidden /></button>
          <button type="button" aria-label="Ảnh sau" className={ARROW} onClick={() => move(1)}><ChevronRight aria-hidden /></button>
        </div>
      </div>
      <Reveal kind="slide">
        <div ref={rail} tabIndex={0} role="group" aria-label="Ảnh giới thiệu ứng dụng" onKeyDown={onKeyDown}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
          className={cn(
            "relative flex cursor-grab snap-x snap-mandatory scroll-px-[clamp(20px,4.5vw,72px)] gap-5 overflow-x-auto outline-none select-none [scrollbar-width:none]",
            "focus-visible:ring-3 focus-visible:ring-action/40 data-dragging:cursor-grabbing data-dragging:snap-none", EDGE)}>
          {ITEMS.map(({ src, alt, caption, screen }) => (
            <figure key={src} className="shrink-0 snap-start">
              {/* Both kinds share one height, so the strip has a level top and bottom edge. */}
              <div className={cn("relative h-[min(60vh,560px)] overflow-hidden rounded-[10px] bg-landing-mist",
                screen ? "aspect-[1.6] max-w-[86vw] border border-[#d6dfef]" : "w-[min(80vw,440px)]")}>
                <Image src={src} alt={alt} fill draggable={false} sizes={screen ? "896px" : "440px"}
                  className={cn("object-cover", screen && "object-top")} />
              </div>
              <figcaption className="mt-3.5 text-landing-muted">{caption}</figcaption>
            </figure>
          ))}
        </div>
      </Reveal>
    </section>
  );
}
