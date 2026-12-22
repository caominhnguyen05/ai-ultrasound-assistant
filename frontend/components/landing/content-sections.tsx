import { ChevronDown } from "lucide-react";
import Image from "next/image";

import { cn } from "@/lib/utils";

import { DISPLAY, EDGE } from "./styles";

const PRINCIPLES = [
  ["Ứng dụng làm", [
    ["Ghi đúng điều bạn nói", "Mỗi giá trị trên phiếu đều nghe lại được đúng câu bạn đã đọc."],
    ["Báo chỗ chưa chắc", "Thiếu đơn vị hoặc nghe chưa rõ, ô đó được đánh dấu “Cần xác nhận”."],
    ["Để bạn quyết định", "Bạn sửa được mọi ô. Phiếu chỉ được tạo khi bạn bấm “Hoàn tất & tải DOCX”."],
  ]],
  ["Ứng dụng không làm", [
    ["Không chẩn đoán", "Ứng dụng không tự thêm kết luận hay đề nghị."],
    ["Không đoán giá trị thiếu", "Mục bạn không nhắc tới sẽ để trống, không ghi là bình thường."],
    ["Không ký thay", "Phần chữ ký trên phiếu luôn để trống cho bác sĩ."],
  ]],
] as const;

const QUESTIONS = [
  ["Tôi lấy tài khoản ở đâu?", "Người quản lý dự án tạo tài khoản và gửi cho bạn. Ứng dụng không có mục tự đăng ký."],
  ["Có dùng được cho người bệnh thật không?", "Không. Đây là bản thử nghiệm, chưa được thẩm định lâm sàng. Chỉ nhập dữ liệu giả lập."],
  ["Nếu ứng dụng nghe sai thì sao?", "Bạn nghe lại câu đã đọc, sửa trực tiếp trên phiếu hoặc loại lượt ghi âm đó. Hãy kiểm tra từng số trước khi hoàn tất."],
  ["Tôi đọc sai một số, có phải ghi lại từ đầu không?", "Không. Đọc lại chỉ số đó, giá trị mới nhất được dùng và ứng dụng báo rằng số đã thay đổi."],
  ["Tôi cần thiết bị gì?", "Máy tính có micro và trình duyệt Chrome. Mỗi lượt ghi âm dài tối đa 60 giây."],
];

const SECTION_TITLE = cn(DISPLAY, "text-[clamp(36px,4.2vw,68px)] leading-[1.13]");

export function Principles() {
  return (
    <section id="nguyen-tac" className="grid bg-landing-mist md:grid-cols-[5fr_7fr]">
      <div className="relative h-[60vw] md:h-auto">
        <div className="relative h-full md:sticky md:top-0 md:h-svh md:max-h-full">
          {/* A wide picture (2.65:1) cropped to a tall frame: its full width follows the frame's height. */}
          <Image src="/landing/coat.jpg" alt="Bác sĩ mặc áo blouse trắng" fill sizes="(min-width: 768px) 265vh, 160vw" className="object-cover" />
        </div>
      </div>
      <div className="px-[clamp(20px,6vw,100px)] py-[clamp(70px,8vw,130px)]">
        <h2 className={SECTION_TITLE}>Bác sĩ là người <span className="whitespace-nowrap">quyết định</span> cuối cùng</h2>
        {PRINCIPLES.map(([title, items]) => (
          <div key={title}>
            <h3 className="mt-13 font-semibold text-landing-accent">{title}</h3>
            <ul>
              {items.map(([name, text]) => (
                <li key={name} className="grid gap-x-7 gap-y-1 border-b border-[#cddde5] py-5 xl:grid-cols-[12.5em_1fr]">
                  <h4 className="text-lg/snug font-semibold">{name}</h4>
                  <p className="text-landing-muted">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export function FAQ() {
  return (
    <section id="hoi-dap" className={cn("mx-auto max-w-[1180px] py-[clamp(90px,10vw,150px)]", EDGE)}>
      <h2 className={SECTION_TITLE}>Trước khi bắt đầu</h2>
      <div className="mt-11 border-b border-[#d3e0e6]">
        {QUESTIONS.map(([question, answer]) => (
          <details key={question} className="group border-t border-[#d3e0e6]">
            <summary className="flex scroll-mt-24 cursor-pointer list-none items-start justify-between gap-6 rounded-sm py-6 text-lg/snug font-semibold outline-none hover:text-landing-accent focus-visible:ring-3 focus-visible:ring-action/40 [&::-webkit-details-marker]:hidden">
              {question}
              <ChevronDown aria-hidden className="mt-0.5 size-5 shrink-0 text-landing-accent transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <p className="max-w-[44em] pr-10 pb-7 text-landing-muted">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
