import { expect, test } from "@playwright/test";
import { gotoApp, RESULT_STATUS, setupMockExtract } from "./helpers";

const LETTER_TEXT = [
    "Stadtwerke Musterstadt GmbH",
    "Hauptstraße 1",
    "12345 Musterstadt",
    "3. Dezember 2026",
    "84,20 €",
    "RE-2026-00123",
    "info@example.com",
].join("\n");

test.describe("verify / result data path", () => {
    test("renders verified, unverified and needs-review fields with source highlighting", async ({
        page,
    }) => {
        const api = await setupMockExtract(page);

        await gotoApp(page);
        await page.locator("#letter-textarea").fill(LETTER_TEXT);
        await page.getByRole("button", { name: "Analyze Letter" }).click();

        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        expect(api.requests).toHaveLength(1);
        expect(api.requests[0]).toEqual({ letterText: LETTER_TEXT });

        await expect(page.getByText("Stadtwerke Musterstadt GmbH").first()).toBeVisible();
        await expect(page.getByText("€84.20", { exact: true })).toBeVisible();
        await expect(page.getByText("3 December 2026", { exact: true })).toBeVisible();
        await expect(page.getByText('Invalid ISO date (got "bald")')).toBeVisible();
        await expect(page.locator('input[type="text"]').nth(0)).toHaveValue("0123 456789");

        await expect(page.locator('mark[data-field="sender"]')).toContainText(
            "Stadtwerke Musterstadt GmbH",
        );

        await page.locator("button", { hasText: "Stadtwerke Musterstadt GmbH" }).click();
        await expect(
            page.locator('mark[data-field="sender"]').getByText("Sender", { exact: true }),
        ).toBeVisible();
    });

    test("editing an invalid field and verifying it clears the review reason", async ({ page }) => {
        await setupMockExtract(page);

        await gotoApp(page);
        await page.locator("#letter-textarea").fill(LETTER_TEXT);
        await page.getByRole("button", { name: "Analyze Letter" }).click();
        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();

        const deadlineInput = page.locator('input[type="text"]').nth(1);
        await deadlineInput.fill("2026-12-17");
        await page.getByRole("button", { name: "Verify" }).nth(1).click();

        await expect(page.getByText('Invalid ISO date (got "bald")')).toHaveCount(0);
        await expect(page.getByText("17 December 2026", { exact: true })).toBeVisible();
        // senderPhone is still unverified, so the overall status stays needs review.
        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
    });
});
