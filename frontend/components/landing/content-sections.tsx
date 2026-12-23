import { cn } from "@/lib/utils";

import { FaqItem } from "./faq-item";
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
          <FaqItem key={question} question={question} answer={answer} />
        ))}
      </div>
    </section>
  );
}
