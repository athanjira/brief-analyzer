import { expect, test } from "@playwright/test";
import { mockLetterResult } from "../lib/mock-result";
import { errorAlert, fulfillJson, gotoApp, RESULT_STATUS, setupMockExtract } from "./helpers";

test("stopping an in-flight extraction cancels it without showing an error", async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
        release = resolve;
    });

    await setupMockExtract(page, async (route) => {
        await gate;
        try {
            await fulfillJson(route, mockLetterResult());
        } catch {
            // The client may have already aborted the request.
        }
    });

    const failedApiRequests: Array<{ url: string; errorText: string }> = [];
    page.on("requestfailed", (request) => {
        if (new URL(request.url()).pathname === "/api/extract-letter") {
            failedApiRequests.push({
                url: request.url(),
                errorText: request.failure()?.errorText ?? "",
            });
        }
    });

    const letterText = "Bitte überweisen Sie den Betrag bis zum 17. Dezember 2026.";

    await gotoApp(page);
    await page.locator("#letter-textarea").fill(letterText);
    await page.getByRole("button", { name: "Analyze Letter" }).click();

    await expect(page.getByRole("status")).toContainText("Reading your letter...");
    await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();

    await page.getByRole("button", { name: "Stop" }).click();

    await expect(page.getByRole("status")).toHaveCount(0);
    await expect(page.locator("#letter-textarea")).toHaveValue(letterText);
    await page.waitForTimeout(300);
    await expect(errorAlert(page)).toHaveCount(0);
    await expect(page.getByText(RESULT_STATUS, { exact: true })).toHaveCount(0);

    await expect.poll(() => failedApiRequests).toHaveLength(1);
    expect(failedApiRequests[0].errorText).toMatch(/abort/i);

    release();
});

test("stopping photo extraction keeps the selected file on the form", async ({ page }) => {
    await setupMockExtract(page);

    await gotoApp(page);
    await page.locator("#letter-file").setInputFiles("test-data/termin.jpg");
    await expect(page.getByText("File selected — ready to analyze")).toBeVisible();

    await page.getByRole("button", { name: "Analyze Letter" }).click();
    await expect(page.getByRole("status")).toBeVisible();
    await page.getByRole("button", { name: "Stop" }).click();

    await expect(page.getByRole("status")).toHaveCount(0);
    await expect(page.getByText("termin.jpg")).toBeVisible();
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    await expect(page.getByText("File selected — ready to analyze")).toBeVisible();
    await expect(page.getByRole("button", { name: "Analyze Letter" })).toBeEnabled();
    await expect(page.locator("#letter-textarea")).toHaveCount(0);
    await expect(errorAlert(page)).toHaveCount(0);
});
