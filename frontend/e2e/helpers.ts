import { expect, type Page } from "@playwright/test";

export const BACKEND = "http://127.0.0.1:8766";

/** Creates a synthetic session and leaves the page on its exam screen. */
export async function createSession(page: Page, code: string) {
  await page.goto("/sessions/new");
  await page.getByLabel("Họ và tên").fill(`Bệnh nhân Giả lập ${code}`);
  await page.getByLabel("Mã người bệnh").fill(code);
  await page.getByText("Tôi xác nhận chỉ sử dụng dữ liệu giả lập").click();
  await page.getByRole("button", { name: "Tạo phiên" }).click();
  await expect(page.getByRole("heading", { name: `Bệnh nhân Giả lập ${code}` })).toBeVisible();
}

/** Records one utterance with the fake microphone. The mock ASR always hears the same text. */
export async function dictate(page: Page) {
  const before = await page.getByText(/^Lượt #\d+$/).count();
  await page.getByRole("button", { name: "Bắt đầu ghi âm" }).click();
  await expect(page.getByRole("timer")).toHaveText(/0:01/);
  await page.getByRole("button", { name: "Dừng ghi âm" }).click();
  await expect(page.getByText(/^Lượt #\d+$/)).toHaveCount(before + 1);
}

/** The value box of a report field, by its field key. */
export const fieldInput = (page: Page, key: string) => page.locator(`#field-${key} input`);

export async function openFinalize(page: Page) {
  await page.getByRole("button", { name: "Hoàn tất & tải DOCX" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return {
    dialog,
    confirm: dialog.getByRole("button", { name: "Hoàn tất & tải DOCX" }),
    acknowledge: () => dialog.getByRole("checkbox").click(),
    close: async () => {
      await dialog.getByRole("button", { name: "Hủy" }).click();
      await expect(dialog).toBeHidden();
    },
  };
}
