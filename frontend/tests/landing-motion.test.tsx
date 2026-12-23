import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { CaseWalk } from "@/components/landing/case-walk";
import { FAQ } from "@/components/landing/content-sections";
import { EndCopy, EndSection } from "@/components/landing/end-section";
import { Gallery } from "@/components/landing/gallery";
import { HeroCopy } from "@/components/landing/hero-copy";
import { Principles } from "@/components/landing/principles";

/** jsdom has no Web Animations: these finish only when the test says so. */
type Played = { el: Element; frames: Record<string, unknown>; options: KeyframeAnimationOptions; finish: () => void };
let played: Played[] = [];
let reduced = false;
let watched: (() => void)[] = [];
const enter = () => watched.forEach((report) => report());

beforeEach(() => {
  played = [];
  reduced = false;
  watched = [];
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion") ? reduced : true, addEventListener: () => {}, removeEventListener: () => {},
  }));
  Element.prototype.animate = function (this: Element, frames: unknown, options: unknown) {
    const animation = { onfinish: null as null | (() => void), playState: "running", currentTime: 0, cancel() {}, commitStyles() {}, play() {}, pause() {} };
    played.push({
      el: this, frames: frames as Record<string, unknown>, options: options as KeyframeAnimationOptions,
      finish: () => animation.onfinish?.(),
    });
    return animation as unknown as Animation;
  };
  vi.stubGlobal("IntersectionObserver", class {
    constructor(private report: (entries: unknown[]) => void) {}
    observe(target: Element) { watched.push(() => this.report([{ target, isIntersecting: true }])); }
    unobserve() {}
    disconnect() {}
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  delete (Element.prototype as Partial<Element>).animate;
  vi.unstubAllGlobals();
});

const finishAll = () => act(async () => { played.forEach((p) => p.finish()); });
const question = () => screen.getByText("Tôi lấy tài khoản ở đâu?");
const box = () => question().closest("details")!;

it("an answer stays in place until its closing movement has ended", async () => {
  render(<FAQ />);
  fireEvent.click(question());
  expect(box().open).toBe(true);
  await finishAll();
  expect(box().open).toBe(true);
  fireEvent.click(question());
  expect(box().open).toBe(true);
  await finishAll();
  expect(box().open).toBe(false);
});

it("pressing again while an answer closes opens it for good", async () => {
  render(<FAQ />);
  fireEvent.click(question());
  await finishAll();
  fireEvent.click(question());
  fireEvent.click(question());
  await finishAll();
  expect(box().open).toBe(true);
});

it("with reduced motion the browser opens and closes the answer at once", () => {
  reduced = true;
  render(<FAQ />);
  fireEvent.click(question());
  expect(box().open).toBe(true);
  fireEvent.click(question());
  expect(box().open).toBe(false);
  expect(played).toEqual([]);
});

const placeSectionAt = (top: number) =>
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top, bottom: top + 400, height: 400 } as DOMRect);

const title = () => screen.getByRole("heading", { level: 2 }).parentElement!;
const card = (name: string) => screen.getByRole("heading", { level: 3, name }).parentElement!;
const blocks = () => [title(), card("Ứng dụng làm"), card("Ứng dụng không làm")];

it("the principles title and both cards wait below the screen, then fade in one after another", () => {
  placeSectionAt(5000);
  render(<Principles />);
  expect(blocks().map((el) => el.style.opacity)).toEqual(["0", "0", "0"]);
  expect(played).toEqual([]);
  act(() => enter());
  const delays = blocks().map((el) => played.find((p) => p.el === el && "opacity" in p.frames)!.options.delay ?? 0);
  expect(delays).toEqual([...new Set(delays)].sort((a, b) => a - b));
  // The values on the cards do not move by themselves.
  expect(played.every((p) => blocks().includes(p.el as HTMLElement))).toBe(true);
});

it("the principles are simply there when already on screen or motion is reduced", () => {
  placeSectionAt(100);
  const { unmount } = render(<Principles />);
  expect(blocks().map((el) => el.style.opacity)).toEqual(["", "", ""]);
  unmount();
  reduced = true;
  placeSectionAt(5000);
  render(<Principles />);
  expect(blocks().map((el) => el.style.opacity)).toEqual(["", "", ""]);
});

it("the closing title, button and notice fade in one after another while the photo settles", () => {
  placeSectionAt(5000);
  const { container } = render(<EndSection><EndCopy viewer={{ signedIn: false }} /></EndSection>);
  const lines = [screen.getByRole("heading"), screen.getByRole("link"), screen.getByText(/Bản thử nghiệm/)].map((el) => el.parentElement!);
  const photo = container.querySelector("img")!.parentElement!;
  expect(lines.map((el) => el.style.opacity)).toEqual(["0", "0", "0"]);
  expect(photo.style.transform).toBe("scale(1.05)");
  expect(photo.style.opacity).toBe(""); // the photo is never blank
  act(() => enter());
  const delays = lines.map((el) => played.find((p) => p.el === el)!.options.delay ?? 0);
  expect(delays).toEqual([...new Set(delays)].sort((a, b) => a - b));
  expect(played.some((p) => p.el === photo)).toBe(true);
});

it("the gallery strip slides in from the right, as a hint that it can be dragged", () => {
  placeSectionAt(5000);
  render(<Gallery />);
  const strip = screen.getByRole("group", { name: "Ảnh giới thiệu ứng dụng" }).parentElement!;
  expect(strip.style.transform).toBe("translateX(60px)");
  expect(strip.closest("section")).toHaveClass("overflow-x-clip"); // no sideways page scroll meanwhile
  act(() => enter());
  expect(played.some((p) => p.el === strip)).toBe(true);
});

it("the hero lines come in one after another", () => {
  render(<><style>{".landing-rise { opacity: 0 }"}</style><HeroCopy viewer={{ signedIn: false }} /></>);
  const delays = played.filter((p) => "opacity" in p.frames).map((p) => p.options.delay ?? 0);
  expect(delays).toHaveLength(4);
  expect(delays).toEqual([...delays].sort((a, b) => a - b));
  expect(new Set(delays).size).toBe(4);
});

it("hero lines that a slow page has already shown are not hidden again", () => {
  render(<><style>{".landing-rise { opacity: 1 }"}</style><HeroCopy viewer={{ signedIn: false }} /></>);
  expect(played).toEqual([]);
});

it("the walk eases to where a scroll leads instead of jumping there", async () => {
  vi.stubGlobal("innerHeight", 800);
  const { container } = render(<CaseWalk />);
  const section = container.querySelector("section")!;
  const track = container.querySelector<HTMLElement>("[data-slot=walk-track]")!;
  Object.defineProperty(track, "offsetWidth", { value: 5000 });
  Object.defineProperty(track.parentElement!, "clientWidth", { value: 1500 });
  const x = () => -Number(/translate3d\((-?[\d.]+)px/.exec(track.style.transform)?.[1] ?? 0);
  section.getBoundingClientRect = () => ({ top: -400, height: 4800 }) as DOMRect; // 10% of the way
  fireEvent.scroll(window);
  const seen: number[] = [];
  await vi.waitFor(() => { seen.push(x()); expect(x()).toBeCloseTo(350, 0); }, { timeout: 3000, interval: 16 });
  expect(seen.some((v) => v > 0 && v < 340)).toBe(true);
  expect(Math.max(...seen)).toBeLessThan(352); // it never swings past the target
});
