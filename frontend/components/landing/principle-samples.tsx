"use client";

import { useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Large value on the sample sheet, shared by the fixed and the editable one. */
export const VALUE = "text-4xl/none font-medium tracking-[-0.03em] tabular-nums";

export function SampleLabel({ htmlFor, children }: { htmlFor?: string; children: ReactNode }) {
  const className = "min-w-11 text-[15px]/snug font-medium text-landing-muted";
  return htmlFor ? <label htmlFor={htmlFor} className={className}>{children}</label> : <span className={className}>{children}</span>;
}

export function Tag({ warn, live, children }: { warn?: boolean; live?: boolean; children: string }) {
  return (
    <span role={live ? "status" : undefined} className={cn(
      "rounded-full border px-2.5 py-1 text-[13px]/snug font-medium whitespace-nowrap",
      warn ? "border-[#e6c16a] bg-[#fff3d6] text-[#6b4700]" : "border-[#c6d2d9] bg-panel-card",
    )}>
      {children}
    </span>
  );
}

/** A value whose unit was not heard: the visitor can confirm it, as in the app. */
export function UnitSample() {
  const [confirmed, setConfirmed] = useState(false);
  return (
    <>
      <SampleLabel>Ao</SampleLabel>
      <span className={VALUE}>30</span>
      <span className="text-landing-muted">{confirmed ? "mm" : "?"}</span>
      <Tag live warn={!confirmed}>{confirmed ? "Đã ghi nhận" : "Cần xác nhận"}</Tag>
      {!confirmed && (
        <button type="button" onClick={() => setConfirmed(true)}
          className="rounded-[6px] bg-action px-3 py-1.5 text-[13px]/snug font-semibold whitespace-nowrap text-white outline-none hover:bg-action-hover focus-visible:ring-3 focus-visible:ring-action/40">
          Xác nhận mm
        </button>
      )}
    </>
  );
}

const HEARD = "41";

/** A value the visitor can correct. Nothing is sent or stored. */
export function ValueSample() {
  const [value, setValue] = useState(HEARD);
  return (
    <>
      <SampleLabel htmlFor="principle-la">LA</SampleLabel>
      <input id="principle-la" value={value} inputMode="numeric" autoComplete="off"
        onChange={(e) => setValue(e.target.value.replace(/\D/g, "").slice(0, 3))}
        style={{ width: `${Math.max(2, value.length) * 0.95}ch` }}
        className={cn(VALUE, "rounded-none border-b-2 border-action bg-transparent outline-none focus-visible:ring-3 focus-visible:ring-action/40")} />
      <span className="text-landing-muted">mm</span>
      <Tag live>{value === "" ? "Chưa ghi nhận" : value === HEARD ? "Đã ghi nhận" : "Nhập tay"}</Tag>
    </>
  );
}
