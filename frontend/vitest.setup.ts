import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => cleanup());

// jsdom has no matchMedia. The sidebar reads the width itself and uses this only to hear of changes.
if (typeof window !== "undefined") {
  window.matchMedia ??= ((media: string) => ({
    media, matches: false, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}
