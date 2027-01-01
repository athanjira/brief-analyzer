import { expect, test } from "@playwright/test";
import { gotoApp, RESULT_STATUS, setupMockExtract } from "./helpers";

test.describe("image OCR path", () => {
    test.setTimeout(120_000);

    test("reads a photo locally, sends the OCR text and renders the result", async ({ page }) => {
        const api = await setupMockExtract(page);

        await gotoApp(page);
        await page.locator("#letter-file").setInputFiles("test-data/termin.jpg");
        await expect(page.getByText("File selected — ready to analyze")).toBeVisible();

        await page.getByRole("button", { name: "Analyze Letter" }).click();
        await expect(page.getByRole("status")).toContainText("Reading your letter...");

        await expect.poll(() => api.requests.length, { timeout: 90_000 }).toBe(1);
        const letterText = api.requests[0].letterText ?? "";
        expect(letterText.replace(/\s+/g, "").length).toBeGreaterThan(50);

        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toHaveCount(0);
    });
});
