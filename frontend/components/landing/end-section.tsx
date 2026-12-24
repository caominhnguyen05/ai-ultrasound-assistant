import Image from "next/image";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { LoginButton, StartLink } from "./landing-button";
import { PHOTOS } from "./photos";
import { Reveal } from "./reveal";
import { DISPLAY, EDGE } from "./styles";
import type { Viewer } from "./viewer";

/** The closing photo. Title, button and prototype notice sit inside it, bottom left. */
export function EndSection({ children }: { children: ReactNode }) {
  return (
    <section className={cn("pb-[clamp(20px,4.5vw,72px)]", EDGE)}>
      <div data-reveal-group className="relative flex min-h-[min(77vh,760px)] items-end overflow-hidden rounded-[20px] bg-landing-ink text-white">
        <Reveal kind="settle" className="absolute inset-0">
          <Image src={PHOTOS.doctor} placeholder="blur" alt="" fill sizes="max(92vw, 55vh)" className="object-cover" />
        </Reveal>
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,rgb(9_38_54/.6),rgb(9_38_54/.1)_80%),linear-gradient(0deg,rgb(9_38_54/.9),rgb(9_38_54/.25)_75%)]" />
        <div className="relative p-[clamp(24px,4.5vw,72px)]">{children}</div>
      </div>
    </section>
  );
}

export function EndCopy({ viewer }: { viewer: Viewer }) {
  return (
    <>
      <Reveal>
        <h2 className={cn(DISPLAY, "mb-7 text-[clamp(42px,6vw,100px)] leading-[1.12]")}>
          {!viewer.signedIn ? "Bắt đầu ca đầu tiên" : viewer.admin ? "Quản lý ứng dụng" : "Sẵn sàng cho ca tiếp theo"}
        </h2>
      </Reveal>
      <Reveal order={1}>
        {viewer.signedIn ? <StartLink admin={viewer.admin} /> : <LoginButton />}
      </Reveal>
      <Reveal order={2}>
        <p className="mt-7 max-w-[44em]">
          Bản thử nghiệm, chưa được thẩm định lâm sàng. Chỉ dùng dữ liệu giả lập, không nhập thông tin người bệnh thật.
        </p>
      </Reveal>
    </>
  );
}
