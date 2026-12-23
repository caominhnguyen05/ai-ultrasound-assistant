import { cn } from "@/lib/utils";

import { LoginButton, StartLink } from "./landing-button";
import { Rise } from "./rise";
import { DISPLAY } from "./styles";
import type { Viewer } from "./viewer";

const SUBTITLE = "mt-5 mb-7 max-w-[34em] text-[clamp(17px,1.35vw,21px)] leading-relaxed text-pretty";

export function HeroCopy({ viewer }: { viewer: Viewer }) {
  if (viewer.signedIn) {
    return (
      <div className="min-w-0">
        <h1 className={cn(DISPLAY, "text-[clamp(46px,7.2vw,124px)] leading-[1.12] wrap-anywhere")}>
          <Rise as="span" className="inline-block">Xin chào{viewer.name && `, ${viewer.name}`}</Rise>
        </h1>
        <Rise as="p" order={1} className={SUBTITLE}>
          {viewer.admin ? "Quản lý tài khoản bác sĩ và xem số liệu sử dụng." : "Bắt đầu một phiên mới, hoặc mở lại phiếu bạn đang làm dở."}
        </Rise>
        <Rise order={2}><StartLink admin={viewer.admin} /></Rise>
      </div>
    );
  }
  return (
    <div className="min-w-0">
      {/* Breaks between the clauses, never inside "siêu âm". */}
      <h1 className={cn(DISPLAY, "text-[clamp(38px,6.2vw,108px)] leading-[1.12]")}>
        <Rise as="span" className="inline-block">Đọc kết quả <span className="whitespace-nowrap">siêu âm,</span></Rise>{" "}
        <Rise as="span" order={1} className="inline-block">phiếu tự điền.</Rise>
      </h1>
      <Rise as="p" order={2} className={SUBTITLE}>
        Bạn đọc thành tiếng trong lúc siêu âm tim. Ứng dụng ghi lại từng số, điền vào phiếu và chờ bạn kiểm tra.
      </Rise>
      <Rise order={3}><LoginButton /></Rise>
    </div>
  );
}
