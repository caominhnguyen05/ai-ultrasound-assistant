import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

import { EDGE, SECTION_TITLE } from "./styles";

const QUESTIONS = [
  ["Tôi lấy tài khoản ở đâu?", "Người quản lý dự án tạo tài khoản và gửi cho bạn. Ứng dụng không có mục tự đăng ký."],
  ["Có dùng được cho người bệnh thật không?", "Không. Đây là bản thử nghiệm, chưa được thẩm định lâm sàng. Chỉ nhập dữ liệu giả lập."],
  ["Nếu ứng dụng nghe sai thì sao?", "Bạn nghe lại câu đã đọc, sửa trực tiếp trên phiếu hoặc loại lượt ghi âm đó. Hãy kiểm tra từng số trước khi hoàn tất."],
  ["Tôi đọc sai một số, có phải ghi lại từ đầu không?", "Không. Đọc lại chỉ số đó, giá trị mới nhất được dùng và ứng dụng báo rằng số đã thay đổi."],
  ["Tôi cần thiết bị gì?", "Máy tính có micro và trình duyệt Chrome hoặc Edge. Mỗi lượt ghi âm dài tối đa 60 giây."],
];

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
