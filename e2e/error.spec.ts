import { expect, test } from "@playwright/test";
import { mockLetterResult } from "../lib/mock-result";
import { errorAlert, fulfillJson, gotoApp, RESULT_STATUS, setupMockExtract } from "./helpers";

test.describe("API error path", () => {
    test("shows a service error, hides the loader, and retries on demand", async ({ page }) => {
        let attempt = 0;
        const api = await setupMockExtract(page, async (route) => {
            attempt += 1;
            if (attempt === 1) {
                await fulfillJson(route, {
                    error: {
                        code: "SERVICE_UNAVAILABLE",
                        message: "The extraction service is temporarily unavailable. Please try again later.",
                    },
                }, 503);
                return;
            }
            await fulfillJson(route, mockLetterResult());
        });

        await gotoApp(page);
        await page.locator("#letter-textarea").fill("Ein Brief, der zuerst einen Fehler auslöst.");
        await page.getByRole("button", { name: "Analyze Letter" }).click();

        const alert = errorAlert(page);
        await expect(alert).toContainText("Service Unavailable");
        await expect(alert).toContainText(
            "The extraction service is temporarily unavailable. Please try again later.",
        );
        await expect(page.getByRole("status")).toHaveCount(0);
        expect(api.requests).toHaveLength(1);

        await page.getByRole("button", { name: "Try Again" }).click();
        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        expect(api.requests).toHaveLength(2);
        await expect(page.getByRole("status")).toHaveCount(0);
    });

    test("shows the rate limit message with the wait time", async ({ page }) => {
        await setupMockExtract(page, async (route) => {
            await fulfillJson(
                route,
                { error: { code: "RATE_LIMITED", message: "Too many requests" } },
                429,
                { "Retry-After": "30" },
            );
        });

        await gotoApp(page);
        await page.locator("#letter-textarea").fill("Ein Brief, der das Rate-Limit auslöst.");
        await page.getByRole("button", { name: "Analyze Letter" }).click();

        const alert = errorAlert(page);
        await expect(alert).toContainText("Rate Limit Reached");
        await expect(alert).toContainText("try again in 30 seconds");
        await expect(page.getByRole("status")).toHaveCount(0);
    });
});
