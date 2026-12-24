import { Check, X } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { PHOTOS } from "./photos";

import { SampleLabel, Tag, UnitSample, VALUE, ValueSample } from "./principle-samples";
import { Reveal } from "./reveal";
import { EDGE, SECTION_TITLE } from "./styles";

const BLANK = "border-b-2 border-dotted border-[#8fa3af]";

type Row = { name: string; text: ReactNode; sample: ReactNode };

/** What the app does is filled in; what it does not do is left blank. Synthetic values. */
const GROUPS: { title: string; does: boolean; rows: Row[] }[] = [
  {
    title: "Ứng dụng làm",
    does: true,
    rows: [
      {
        name: "Ghi đúng điều bạn nói",
        text: "Mỗi giá trị trên phiếu đều nghe lại được đúng câu bạn đã đọc.",
        sample: (
          <>
            <SampleLabel>LVIDd</SampleLabel>
            <span className={VALUE}>52</span>
            <span className="text-landing-muted">mm</span>
            <q className="text-sm/snug text-landing-muted [quotes:'“'_'”']">
              <mark className="bg-[#d6ebf6] text-landing-ink">LVIDd 52 mm</mark>, LVIDs 38 mm
            </q>
          </>
        ),
      },
      {
        name: "Báo chỗ chưa chắc",
        text: "Thiếu đơn vị hoặc nghe chưa rõ, ô đó được đánh dấu “Cần xác nhận”.",
        sample: <UnitSample />,
      },
      {
        name: "Để bạn quyết định",
        text: "Bạn sửa được mọi ô. Phiếu chỉ được tạo khi bạn bấm “Hoàn tất & tải DOCX”.",
        sample: <ValueSample />,
      },
    ],
  },
  {
    title: "Ứng dụng không làm",
    does: false,
    rows: [
      {
        name: "Không chẩn đoán",
        text: "Ứng dụng không tự thêm kết luận hay đề nghị.",
        sample: <><SampleLabel>Kết luận</SampleLabel><span className={cn(BLANK, "h-7 flex-1")} /></>,
      },
      {
        name: "Không đoán giá trị thiếu",
        text: <>Mục bạn không nhắc tới sẽ để trống, không ghi <span className="whitespace-nowrap">là bình thường.</span></>,
        sample: (
          <>
            <SampleLabel>PASP</SampleLabel>
            <span className={cn(BLANK, "h-7 w-14")} />
            <span className="text-landing-muted">mmHg</span>
            <Tag>Chưa ghi nhận</Tag>
          </>
        ),
      },
      {
        name: "Không ký thay",
        text: <>Phần chữ ký trên phiếu luôn để trống <span className="whitespace-nowrap">cho bác sĩ.</span></>,
        sample: (
          <span className="flex h-15 flex-1 items-start border-[1.5px] border-[#8fa3af] px-3 py-1.5">
            <SampleLabel>Bác sĩ đọc kết quả</SampleLabel>
          </span>
        ),
      },
    ],
  },
];

/** The principles as a sample report sheet in two parts beside the doctor (mockup B, D107). On wide screens the
 *  photo is as wide as the page and stays in view while the sheet scrolls past it; on narrow
 *  screens it sits between the title and the sheet. */
export function Principles() {
  return (
    <section id="nguyen-tac" className="relative bg-[#0d1016] text-white">
      <div className="absolute inset-0">
        <div className="relative top-40 h-[58vw] overflow-hidden mask-[linear-gradient(transparent,#000_22%)] lg:sticky lg:top-0 lg:aspect-[2.65] lg:h-auto lg:mask-[linear-gradient(#000_72%,transparent)]">
          {/* Moved right on wide screens, so the sheet covers the empty dark side and not the doctor. */}
          <Image src={PHOTOS.coat} placeholder="blur" alt="Bác sĩ mặc áo blouse trắng, tay cầm ống nghe" fill sizes="(min-width: 1024px) 100vw, 154vw"
            className="object-cover object-[79%_50%] lg:translate-x-[10%]" />
        </div>
      </div>
      <div className={cn("relative pt-24 pb-14", EDGE)}>
        <Reveal>
          <h2 className={SECTION_TITLE}>Bác sĩ là người <br /><span className="whitespace-nowrap">quyết định</span> cuối cùng</h2>
        </Reveal>
        <div className="mt-[42vw] space-y-4 text-landing-ink lg:mt-9 lg:w-[56vw] lg:max-w-[960px]">
          {GROUPS.map(({ title, does, rows }, i) => (
            <Reveal key={title} order={i + 1} className="overflow-hidden rounded-[4px] bg-white shadow-[0_24px_70px_rgb(0_0_0/.45)]">
              <h3 className={cn("flex items-center gap-2.5 px-5 py-2.5 text-xl/snug font-semibold sm:px-9",
                does ? "bg-landing-accent text-white" : "bg-[#c9d4db]")}>
                {does ? <Check aria-hidden className="size-6" strokeWidth={2.5} /> : <X aria-hidden className="size-6" strokeWidth={2.5} />}
                {title}
              </h3>
              <ul className="px-5 py-1 sm:px-9">
                {rows.map(({ name, text, sample }) => (
                  <li key={name} className="grid items-center gap-x-8 gap-y-2 border-b border-[#c3d2da] py-3 last:border-b-0 sm:grid-cols-[1.1fr_1fr]">
                    <div className="flex min-h-10 flex-wrap items-center gap-x-2.5 gap-y-1.5">{sample}</div>
                    <div>
                      <h4 className="font-semibold">{name}</h4>
                      <p className="text-[15px]/snug text-pretty text-landing-muted">{text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
