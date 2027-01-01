import { expect, test } from "@playwright/test";
import { gotoApp, RESULT_STATUS, setupMockExtract } from "./helpers";

test.describe("PDF path", () => {
    test("extracts text from a text PDF and renders the result", async ({ page }) => {
        const api = await setupMockExtract(page);

        await gotoApp(page);
        await page.locator("#letter-file").setInputFiles("test-data/zahlungserinnerung.pdf");
        await expect(page.getByText("File selected — ready to analyze")).toBeVisible();

        await page.getByRole("button", { name: "Analyze Letter" }).click();

        await expect.poll(() => api.requests.length).toBe(1);
        const letterText = api.requests[0].letterText ?? "";
        expect(letterText.replace(/\s+/g, "").length).toBeGreaterThan(50);

        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toHaveCount(0);
    });

    test("OCRs a scanned PDF locally, sends the extracted text and renders the result", async ({
        page,
    }) => {
        test.setTimeout(120_000);
        const api = await setupMockExtract(page);

        await gotoApp(page);
        await page.locator("#letter-file").setInputFiles("test-data/einladung-scanned.pdf");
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
