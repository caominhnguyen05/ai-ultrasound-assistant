"use client";

import { useSpring } from "motion/react";
import Image, { type StaticImageData } from "next/image";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

import { motionAllowed } from "./motion";
import { PHOTOS } from "./photos";
import { DISPLAY, EDGE } from "./styles";

type Item =
  | { step: string; name: string; text: string }
  | { src: StaticImageData; alt: string; frame: keyof typeof FRAMES };

/** Below 821 px every frame is sized for swiping; above, by its place in the pinned strip. */
const FRAMES = {
  photo: { box: "h-[58vh] aspect-[.78] min-[821px]:h-[78vh]", img: "rounded-[14px]", sizes: "61vh" },
  lowPhoto: {
    box: "h-[58vh] aspect-[.78] min-[821px]:mb-[11vh] min-[821px]:self-end", img: "rounded-[14px]", sizes: "46vh",
  },
  screen: {
    box: "w-[84vw] aspect-[1.6] min-[821px]:h-[66vh] min-[821px]:w-auto",
    img: "rounded-[14px] border border-[#d9e5eb] object-top shadow-[0_24px_70px_rgb(18_43_58/.2)]",
    sizes: "(max-width: 820px) 84vw, 106vh",
  },
  document: {
    box: "h-[58vh] aspect-[.773] min-[821px]:h-[80vh]",
    img: "rounded-[3px] shadow-[0_24px_70px_rgb(18_43_58/.24)]", sizes: "67vh",
  },
};

const ITEMS: Item[] = [
  { step: "Bước 1", name: "Tạo phiên", text: "Nhập tên và mã người bệnh giả lập. Mỗi ca siêu âm là một phiên riêng." },
  { src: PHOTOS.gel, alt: "Chuẩn bị đầu dò với gel siêu âm", frame: "photo" },
  { src: PHOTOS.history, alt: "Lịch sử phiên trong ứng dụng", frame: "screen" },
  { step: "Bước 2", name: "Nhấn Space và đọc", text: "“LVIDd 52 mm, LVIDs 38 mm, EF 52%.” Đọc xong nhấn Space lần nữa để dừng." },
  { src: PHOTOS.keys, alt: "Tay bác sĩ trên bàn điều khiển máy siêu âm", frame: "photo" },
  { src: PHOTOS.recording, alt: "Màn hình đang ghi âm", frame: "screen" },
  { step: "Bước 3", name: "Kiểm tra từng số", text: "Bấm “Nghe lượt #2” để nghe lại đúng câu đã đọc. Ô chưa chắc có nhãn “Cần xác nhận”." },
  { src: PHOTOS.values, alt: "Bảng thông số đã điền", frame: "screen" },
  { src: PHOTOS.chambers, alt: "Mô hình cắt ngang các buồng tim", frame: "lowPhoto" },
  { src: PHOTOS.assess, alt: "Phần đánh giá cấu trúc và chức năng tim", frame: "screen" },
  { step: "Bước 4", name: "Hoàn tất và tải DOCX", text: "Bạn xem lại cảnh báo và các mục để trống, rồi xác nhận. Phiếu sẵn sàng để in và ký." },
  { src: PHOTOS.docx, alt: "Phiếu kết quả siêu âm tim dạng DOCX", frame: "document" },
];

/** How the strip follows the scroll: about a third of a second behind, without swinging past. */
const FOLLOW = { stiffness: 160, damping: 26, mass: 0.6, restDelta: 0.0001, restSpeed: 0.0005 };
const LEAP = 0.4;

/** One exam in four steps (mockup B; the top padding and the 80vh document leave room for the header). On wide screens the section is pinned and scrolling down
 *  moves the strip sideways; on narrow screens the strip is swiped. */
export function CaseWalk() {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);

  const spring = useSpring(0, FOLLOW);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 821px)");
    let queued = false;
    let distance = 0;
    const draw = (progress: number) => {
      const strip = track.current;
      if (!strip || !wide.matches) return;
      strip.style.transform = `translate3d(${-progress * distance}px, 0, 0)`;
      section.current?.style.setProperty("--walk-progress", String(progress));
    };
    const follow = () => {
      queued = false;
      const el = section.current;
      const strip = track.current;
      if (!el || !strip) return;
      if (!wide.matches) {
        strip.style.transform = "";
        return;
      }
      const { top, height } = el.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, -top / (height - window.innerHeight)));
      distance = strip.offsetWidth - strip.parentElement!.clientWidth;
      // A leap (a menu link, a reload halfway down) lands at once; the strip must not race past.
      if (!motionAllowed() || Math.abs(progress - spring.get()) > LEAP) {
        spring.jump(progress);
        draw(progress);
      } else {
        spring.set(progress);
        draw(spring.get()); // the distance may have changed with the window
      }
    };
    const onScroll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(follow);
    };
    const stopDrawing = spring.on("change", draw);
    follow();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      stopDrawing();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [spring]);

  return (
    <section ref={section} id="ca-kham" aria-label="Một ca khám" className="min-[821px]:h-[560vh]">
      <div className="pt-14 pb-[50px] min-[821px]:sticky min-[821px]:top-0 min-[821px]:flex min-[821px]:h-screen min-[821px]:min-h-[600px] min-[821px]:items-center min-[821px]:overflow-hidden min-[821px]:pt-14 min-[821px]:pb-0">
        <div ref={track} data-slot="walk-track"
          className={cn("flex snap-x snap-mandatory items-center gap-[clamp(28px,4vw,72px)] overflow-x-auto",
            "min-[821px]:w-max min-[821px]:snap-none min-[821px]:overflow-visible min-[821px]:will-change-transform", EDGE)}>
          {ITEMS.map((item) => "src" in item ? (
            <div key={item.src.src} className={cn("relative shrink-0 snap-center", FRAMES[item.frame].box)}>
              {/* Eager: pictures outside the pinned frame would otherwise appear blank as they slide in. */}
              <Image src={item.src} placeholder="blur" alt={item.alt} fill loading="eager" fetchPriority="low"
                sizes={FRAMES[item.frame].sizes} className={cn("object-cover", FRAMES[item.frame].img)} />
            </div>
          ) : (
            <div key={item.step} className="w-[min(80vw,430px)] shrink-0 snap-center">
              <span className="mb-2.5 block font-semibold text-landing-accent">{item.step}</span>
              <h2 className={cn(DISPLAY, "text-[clamp(38px,3.7vw,60px)] leading-[1.12]")}>{item.name}</h2>
              <p className="mt-[18px] text-landing-muted">{item.text}</p>
            </div>
          ))}
        </div>
        <div aria-hidden className="absolute inset-x-[clamp(20px,4.5vw,72px)] bottom-7 hidden h-0.5 bg-[#d9e5eb] min-[821px]:block">
          <div className="h-full origin-left scale-x-[var(--walk-progress,0)] bg-landing-accent" />
        </div>
      </div>
    </section>
  );
}
