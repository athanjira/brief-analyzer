import { expect, test } from "@playwright/test";
import { gotoApp, RESULT_STATUS, setupMockExtract } from "./helpers";

test.describe("mobile layout", () => {
    test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });

    test("hides the envelope and intro animation on mobile and keeps the form usable", async ({
        page,
    }) => {
        await setupMockExtract(page);
        await gotoApp(page);

        await expect(page.locator(".pe-back")).toBeHidden();
        await expect(page.locator(".pe-flap-wrap")).toBeHidden();
        await expect(page.locator(".pe-front")).toBeHidden();
        await expect(page.locator(".pe-stamp")).toBeHidden();
        await expect(page.locator(".pe-wrap")).not.toHaveAttribute("inert");

        const stage = page.locator(".pe-stage");
        await expect(stage).toHaveCSS("opacity", "1");

        await page.locator("#letter-textarea").fill("Ein Brief auf dem Smartphone.");
        await page.getByRole("button", { name: "Analyze Letter" }).click();

        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        await expect(page.locator(".pe-back")).toBeHidden();
    });
});
