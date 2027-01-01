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
});
