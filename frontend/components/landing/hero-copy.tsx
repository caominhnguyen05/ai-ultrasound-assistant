import { cn } from "@/lib/utils";

import { LandingLink, LoginButton } from "./landing-button";
import { DISPLAY } from "./styles";
import type { Viewer } from "./viewer";

const SUBTITLE = "mt-5 mb-7 max-w-[34em] text-[clamp(17px,1.35vw,21px)] leading-relaxed text-pretty";

export function HeroCopy({ viewer }: { viewer: Viewer }) {
  if (viewer.signedIn) {
    return (
      <div className="min-w-0">
        <h1 className={cn(DISPLAY, "text-[clamp(46px,7.2vw,124px)] leading-[1.12] wrap-anywhere")}>
          Xin chào{viewer.name && `, ${viewer.name}`}
        </h1>
        <p className={SUBTITLE}>Bắt đầu một phiên mới, hoặc mở lại phiếu bạn đang làm dở.</p>
        <LandingLink href="/sessions/new">Tạo phiên mới</LandingLink>
      </div>
    );
  }
  return (
    <div className="min-w-0">
      {/* Breaks between the clauses, never inside "siêu âm". */}
      <h1 className={cn(DISPLAY, "text-[clamp(38px,6.2vw,108px)] leading-[1.12]")}>
        <span className="inline-block">Đọc kết quả <span className="whitespace-nowrap">siêu âm,</span></span>{" "}
        <span className="inline-block">phiếu tự điền.</span>
      </h1>
      <p className={SUBTITLE}>
        Bạn đọc thành tiếng trong lúc siêu âm tim. Ứng dụng ghi lại từng số, điền vào phiếu và chờ bạn kiểm tra.
      </p>
      <LoginButton />
    </div>
  );
}
