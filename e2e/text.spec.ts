import { expect, test } from "@playwright/test";
import { mockLetterResult } from "../lib/mock-result";
import { fulfillJson, gotoApp, RESULT_STATUS, setupMockExtract } from "./helpers";

test("plain text path submits the trimmed letter, shows the loader, then renders the result", async ({
    page,
}) => {
    const letterText = [
        "Sehr geehrte Damen und Herren,",
        "",
        "bitte überweisen Sie 84,20 € bis zum 17. Dezember 2026.",
        "",
        "Mit freundlichen Grüßen",
        "Stadtwerke Musterstadt GmbH",
    ].join("\n");

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
        release = resolve;
    });

    const api = await setupMockExtract(page, async (route) => {
        await gate;
        await fulfillJson(route, mockLetterResult());
    });

    await gotoApp(page);
    await page.locator("#letter-textarea").fill(`${letterText}\n\n`);
    await page.getByRole("button", { name: "Analyze Letter" }).click();

    await expect(page.getByRole("status")).toContainText("Reading your letter...");
    await expect.poll(() => api.requests.length).toBe(1);
    expect(api.requests[0]).toEqual({ letterText });
    await expect(page.getByRole("status")).toBeVisible();

    release();
    await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
});
