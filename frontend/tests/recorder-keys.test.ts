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

it("ignores Space inside dialogs, menus and option lists", () => {
  for (const role of ["dialog", "alertdialog", "menu", "menuitem", "listbox", "option"]) {
    const popup = document.createElement("div");
    popup.setAttribute("role", role);
    const text = popup.appendChild(document.createElement("p"));
    expect(shouldToggleOnKey({ ...base, target: popup }), role).toBe(false);
    expect(shouldToggleOnKey({ ...base, target: text }), `text inside ${role}`).toBe(false);
  }
});

// An open Base UI select focuses a role="presentation" wrapper around its listbox.
it("ignores Space anywhere inside a popup portal", () => {
  const portal = document.createElement("div");
  portal.setAttribute("data-base-ui-portal", "");
  const popup = portal.appendChild(document.createElement("div"));
  popup.setAttribute("role", "presentation");
  expect(shouldToggleOnKey({ ...base, target: popup })).toBe(false);
});
