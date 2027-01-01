import { expect, test } from "@playwright/test";
import { mockLetterResult } from "../lib/mock-result";
import { fulfillJson, gotoApp, RESULT_STATUS, setupMockExtract } from "./helpers";

test.describe("loader progress messages", () => {
    test("plain text shows the reading-letter message while extraction is in flight", async ({
        page,
    }) => {
        let release!: () => void;
        const gate = new Promise<void>((resolve) => {
            release = resolve;
        });
        const api = await setupMockExtract(page, async (route) => {
            await gate;
            await fulfillJson(route, mockLetterResult());
        });

        await gotoApp(page);
        await page.locator("#letter-textarea").fill("Ein Brief, der gerade analysiert wird.");
        await page.getByRole("button", { name: "Analyze Letter" }).click();

        await expect(page.getByRole("status")).toContainText("Reading your letter...");
        await expect.poll(() => api.requests.length).toBe(1);

        release();
        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toHaveCount(0);
    });

    test("scanned PDF shows page progress then switches to reading-letter while Gemini is pending", async ({
        page,
    }) => {
        test.setTimeout(180_000);
        let release!: () => void;
        const gate = new Promise<void>((resolve) => {
            release = resolve;
        });
        const api = await setupMockExtract(page, async (route) => {
            await gate;
            await fulfillJson(route, mockLetterResult());
        });

        await gotoApp(page);
        await page.locator("#letter-file").setInputFiles("test-data/multipage_scan.pdf");
        await page.getByRole("button", { name: "Analyze Letter" }).click();

        await expect(page.getByRole("status")).toContainText(/Scanning page [123] of 3… \d+%/);

        await expect.poll(() => api.requests.length, { timeout: 150_000 }).toBe(1);
        await expect(page.getByRole("status")).toContainText("Reading your letter...");

        release();
        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toHaveCount(0);
    });
});
