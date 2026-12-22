import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { BACKEND, createSession, dictate, fieldInput, openFinalize } from "./helpers";

test.beforeEach(async ({ request }) => {
  await request.post(`${BACKEND}/__e2e/extractor`, { data: { fail: false } });
});

test("happy path: dictate, acknowledge blanks, finalize and download", async ({ page }) => {
  await createSession(page, "E2E-HAPPY");
  await dictate(page);
  await expect(fieldInput(page, "lvidd")).toHaveValue("48");
  await expect(fieldInput(page, "lvids")).toHaveValue("32");
  await expect(fieldInput(page, "lvef")).toHaveValue("62");

  const finalize = await openFinalize(page);
  await expect(finalize.confirm).toBeDisabled();
  await finalize.acknowledge();
  const download = page.waitForEvent("download");
  await finalize.confirm.click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^phieu-sieu-am-tim_E2E-HAPPY_\d{8}_v\d+\.docx$/);
  // A DOCX is a zip archive.
  expect((await readFile(await file.path())).subarray(0, 2).toString()).toBe("PK");
  await expect(page.getByText("Đã xuất", { exact: true })).toBeVisible();
});

test("extraction failure: nothing is applied, finalize is blocked, retry recovers", async ({ page, request }) => {
  await createSession(page, "E2E-FAIL");
  await request.post(`${BACKEND}/__e2e/extractor`, { data: { fail: true } });
  await dictate(page);
  await expect(page.getByText("Báo cáo chưa cập nhật lượt nói mới nhất")).toBeVisible();
  await expect(fieldInput(page, "lvidd")).toHaveValue("");

  const blocked = await openFinalize(page);
  await expect(blocked.dialog.getByText("Chưa thể hoàn tất")).toBeVisible();
  await blocked.acknowledge();
  await expect(blocked.confirm).toBeDisabled();
  await blocked.close();

  await request.post(`${BACKEND}/__e2e/extractor`, { data: { fail: false } });
  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(fieldInput(page, "lvidd")).toHaveValue("48");
  await expect(page.getByText("Báo cáo chưa cập nhật lượt nói mới nhất")).toBeHidden();
});

test("conflict: a manual value is kept and finalize waits for the doctor", async ({ page }) => {
  await createSession(page, "E2E-CONFLICT");
  await dictate(page);
  const lvidd = fieldInput(page, "lvidd");
  await expect(lvidd).toHaveValue("48");
  await lvidd.fill("49");
  await lvidd.press("Enter");
  await expect(page.getByText("Đã lưu")).toBeVisible();

  await dictate(page); // hears 48 again
  const conflict = page.getByRole("group", { name: /^Đối chiếu / });
  await expect(conflict).toBeVisible();
  await expect(lvidd).toHaveValue("49");

  const blocked = await openFinalize(page);
  await blocked.acknowledge();
  await expect(blocked.confirm).toBeDisabled();
  await blocked.close();

  await conflict.getByRole("button", { name: "Giữ giá trị nhập tay" }).click();
  await expect(conflict).toBeHidden();
  await expect(lvidd).toHaveValue("49");
  const finalize = await openFinalize(page);
  await finalize.acknowledge();
  await expect(finalize.confirm).toBeEnabled();
});

test("stale version: an edit in another tab stops finalize", async ({ page, context }) => {
  await createSession(page, "E2E-STALE");
  await dictate(page);
  await expect(fieldInput(page, "lvidd")).toHaveValue("48");

  const other = await context.newPage();
  await other.goto(page.url());
  await fieldInput(other, "lvidd").fill("50");
  await fieldInput(other, "lvidd").press("Enter");
  await expect(other.getByText("Đã lưu")).toBeVisible();

  await page.bringToFront();
  const finalize = await openFinalize(page);
  await finalize.acknowledge();
  let downloads = 0;
  page.on("download", () => downloads++);
  await finalize.confirm.click();
  await expect(finalize.dialog.getByText("Báo cáo đã cập nhật. Vui lòng kiểm tra lại trước khi lưu.")).toBeVisible();
  await expect(fieldInput(page, "lvidd")).toHaveValue("50");
  expect(downloads).toBe(0);
});
