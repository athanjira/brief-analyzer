import { expect, test } from "@playwright/test";
import { mockLetterResult } from "../lib/mock-result";
import { fulfillJson, gotoApp, RESULT_STATUS, setupMockExtract } from "./helpers";

test.describe("image OCR path", () => {
    test.setTimeout(120_000);

    test("reads a photo locally, sends the OCR text and renders the result", async ({ page }) => {
        const base = mockLetterResult();
        let markerSource = "";
        const api = await setupMockExtract(page, async (route, body) => {
            const firstLine = (body.letterText ?? "")
                .split("\n")
                .find((line) => line.trim().length > 0);
            markerSource = (firstLine ?? "").trim();
            await fulfillJson(route, {
                ...base,
                sources: { ...base.sources, sender: markerSource || null },
            });
        });

        await gotoApp(page);
        await page.locator("#letter-file").setInputFiles("test-data/termin.jpg");
        await expect(page.getByText("File selected — ready to analyze")).toBeVisible();

        await page.getByRole("button", { name: "Analyze Letter" }).click();
        await expect(page.getByRole("status")).toContainText(/Reading page|Scanning page/);

        await expect.poll(() => api.requests.length, { timeout: 90_000 }).toBe(1);
        const letterText = api.requests[0].letterText ?? "";
        expect(letterText.replace(/\s+/g, "").length).toBeGreaterThan(50);

        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toHaveCount(0);
        await expect(
            page.getByRole("img", { name: "Original photo: termin.jpg" }),
        ).toHaveAttribute("src", /^blob:/);
        await expect(page.locator('button[data-field="sender"]').first()).toBeVisible();
        expect(markerSource).not.toBe("");
    });

    test("converts a HEIC photo to JPEG and OCRs it", async ({ page }) => {
        const api = await setupMockExtract(page);

        await gotoApp(page);
        await page.locator("#letter-file").setInputFiles("test-data/bibliothek.heic");
        await expect(page.getByText("File selected — ready to analyze")).toBeVisible();
        await expect(page.getByText(/HEIC photos aren't supported/)).toHaveCount(0);

        await page.getByRole("button", { name: "Analyze Letter" }).click();
        await expect(page.getByRole("status")).toContainText(/Reading page|Scanning page/);

        await expect.poll(() => api.requests.length, { timeout: 90_000 }).toBe(1);
        const letterText = api.requests[0].letterText ?? "";
        expect(letterText.replace(/\s+/g, "").length).toBeGreaterThan(50);

        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toHaveCount(0);
        await expect(
            page.getByRole("img", { name: "Original photo: bibliothek.jpg" }),
        ).toHaveAttribute("src", /^blob:/);
    });

    test("reads multiple photo files as pages and maps markers to the right page", async ({
        page,
    }) => {
        const base = mockLetterResult();
        const api = await setupMockExtract(page, async (route) => {
            await fulfillJson(route, {
                ...base,
                sources: { ...base.sources, sender: "Heizung und Warmwasser" },
            });
        });

        await gotoApp(page);
        await page.locator("#letter-file").setInputFiles([
            "test-data/multipage_seite_1.jpg",
            "test-data/multipage_seite_2.jpg",
            "test-data/multipage_seite_3.jpg",
        ]);
        await expect(page.getByText("3 pages selected — ready to analyze")).toBeVisible();

        await page.getByRole("button", { name: "Analyze Letter" }).click();
        await expect(page.getByRole("status")).toContainText(/Reading page|Scanning page/);

        await expect.poll(() => api.requests.length, { timeout: 90_000 }).toBe(1);
        const letterText = api.requests[0].letterText ?? "";
        expect(letterText.replace(/\s+/g, "").length).toBeGreaterThan(1000);
        expect(letterText).toMatch(/Seite 1\s*von 3/);
        expect(letterText).toContain("Heizung und Warmwasser");
        expect(letterText).toMatch(/Seite 3\s*von 3/);

        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toHaveCount(0);

        for (const pageNumber of [1, 2, 3]) {
            await expect(
                page.getByRole("img", {
                    name: `Original photo ${pageNumber}: multipage_seite_${pageNumber}.jpg`,
                }),
            ).toBeVisible();
        }

        const pageTwoPreview = page
            .locator('img[alt="Original photo 2: multipage_seite_2.jpg"]')
            .locator("..");
        await expect(pageTwoPreview.locator('button[data-field="sender"]')).toBeVisible();
        await expect(
            page
                .locator('img[alt="Original photo 1: multipage_seite_1.jpg"]')
                .locator("..")
                .locator('button[data-field="sender"]'),
        ).toHaveCount(0);
    });
});
