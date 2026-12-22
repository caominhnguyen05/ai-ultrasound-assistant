import type { Metadata } from "next";
import { Newsreader } from "next/font/google";

import { CaseWalk } from "@/components/landing/case-walk";
import { FAQ } from "@/components/landing/content-sections";
import { EndCopy, EndSection } from "@/components/landing/end-section";
import { Gallery } from "@/components/landing/gallery";
import { HeroCopy } from "@/components/landing/hero-copy";
import { HeroSlideshow } from "@/components/landing/hero-slideshow";
import { LandingHeader } from "@/components/landing/landing-header";
import { Principles } from "@/components/landing/principles";
import { ForViewer } from "@/components/landing/viewer";
import { cn } from "@/lib/utils";

const newsreader = Newsreader({
  subsets: ["latin", "vietnamese"],
  axes: ["opsz"],
  variable: "--font-newsreader",
});

export const metadata: Metadata = {
  description: "Đọc kết quả siêu âm tim thành tiếng, ứng dụng điền phiếu và chờ bác sĩ kiểm tra. Bản thử nghiệm, chỉ dùng dữ liệu giả lập.",
};

/** Public landing page (D103). Signed-in doctors are greeted by name. */
export default function LandingPage() {
  return (
    <div className={cn(newsreader.variable, "relative text-[17px]/[1.65] text-landing-ink")}>
      <ForViewer>{(viewer) => <LandingHeader viewer={viewer} />}</ForViewer>
      <main>
        <HeroSlideshow>
          <ForViewer>{(viewer) => <HeroCopy viewer={viewer} />}</ForViewer>
        </HeroSlideshow>
        <CaseWalk />
        <Gallery />
        <Principles />
        <FAQ />
        <EndSection>
          <ForViewer>{(viewer) => <EndCopy viewer={viewer} />}</ForViewer>
        </EndSection>
      </main>
    </div>
  );
}
