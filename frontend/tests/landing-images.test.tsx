import { act, fireEvent, render } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { CaseWalk } from "@/components/landing/case-walk";
import { EndSection } from "@/components/landing/end-section";
import { Gallery } from "@/components/landing/gallery";
import { HERO_PHOTOS, HeroSlideshow } from "@/components/landing/hero-slideshow";
import { Principles } from "@/components/landing/principles";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
});

const full = (c: HTMLElement) => c.querySelectorAll("[data-slot=hero-photo]");
const thumbnail = (c: HTMLElement, n: number) => c.querySelectorAll("button")[n];

it("asks for the other full-screen photos only after the first one has arrived", async () => {
  const { container } = render(<HeroSlideshow><p>copy</p></HeroSlideshow>);
  expect(full(container)).toHaveLength(1);
  await act(async () => { fireEvent.load(full(container)[0]); });
  expect(full(container)).toHaveLength(HERO_PHOTOS.length);
});

it("still asks for the others when the first photo fails", () => {
  const { container } = render(<HeroSlideshow><p>copy</p></HeroSlideshow>);
  fireEvent.error(full(container)[0]);
  expect(full(container)).toHaveLength(HERO_PHOTOS.length);
});

it("asks for a picked photo at once, without waiting for the first", () => {
  const { container } = render(<HeroSlideshow><p>copy</p></HeroSlideshow>);
  fireEvent.click(thumbnail(container, 2));
  expect(full(container)).toHaveLength(2);
});

it("every landing picture shows a blurred preview while it loads", () => {
  const { container } = render(
    <>
      <HeroSlideshow><p>copy</p></HeroSlideshow>
      <CaseWalk />
      <Principles />
      <Gallery />
      <EndSection><p>end</p></EndSection>
    </>,
  );
  const pictures = [...container.querySelectorAll("img")];
  expect(pictures.length).toBeGreaterThan(20);
  expect(pictures.filter((img) => !img.style.backgroundImage.includes("data:image"))).toEqual([]);
});
