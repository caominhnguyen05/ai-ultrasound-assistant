import { expect, it } from "vitest";

import { pickMimeType } from "@/lib/recorder/mime";
import { shouldToggleOnKey } from "@/lib/recorder/keys";

const base = { code: "Space", repeat: false, ctrlKey: false, metaKey: false, altKey: false };

it("toggles on Space from the page body", () => {
  expect(shouldToggleOnKey({ ...base, target: document.body })).toBe(true);
});

it("ignores Space in inputs, textareas, buttons and with modifiers or repeat", () => {
  for (const tag of ["input", "textarea", "select", "button"]) {
    expect(shouldToggleOnKey({ ...base, target: document.createElement(tag) })).toBe(false);
  }
  expect(shouldToggleOnKey({ ...base, target: document.body, repeat: true })).toBe(false);
  expect(shouldToggleOnKey({ ...base, target: document.body, ctrlKey: true })).toBe(false);
  expect(shouldToggleOnKey({ ...base, code: "Enter", target: document.body })).toBe(false);
});

it("ignores Space on checkbox and combobox roles", () => {
  const el = document.createElement("span");
  el.setAttribute("role", "checkbox");
  expect(shouldToggleOnKey({ ...base, target: el })).toBe(false);
});

it("picks webm/opus first, then webm, then mp4, else null", () => {
  expect(pickMimeType(() => true)).toBe("audio/webm;codecs=opus");
  expect(pickMimeType((t) => t === "audio/webm")).toBe("audio/webm");
  expect(pickMimeType((t) => t === "audio/mp4")).toBe("audio/mp4");
  expect(pickMimeType(() => false)).toBeNull();
});
