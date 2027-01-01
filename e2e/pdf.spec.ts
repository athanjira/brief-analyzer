import { expect, test } from "@playwright/test";
import { mockLetterResult } from "../lib/mock-result";
import { fulfillJson, gotoApp, RESULT_STATUS, setupMockExtract } from "./helpers";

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
        await expect(
            page.getByRole("img", { name: "Original PDF: zahlungserinnerung.pdf page 1" }),
        ).toHaveAttribute("src", /^blob:/);
        await expect(page.locator(".whitespace-pre-wrap")).toHaveCount(0);
    });

    test("highlights source fields on the rendered original PDF", async ({ page }) => {
        const base = mockLetterResult();
        await setupMockExtract(page, async (route) => {
            await fulfillJson(route, {
                ...base,
                sources: {
                    ...base.sources,
                    sender: "Beispiel GmbH",
                    senderAddress: "Musterstraße 1 · 00000 Musterstadt",
                    amount: "84,50 EUR",
                    referenceNumber: "MUSTER-2026-0042",
                },
            });
        });

        await gotoApp(page);
        await page.locator("#letter-file").setInputFiles("test-data/zahlungserinnerung.pdf");
        await page.getByRole("button", { name: "Analyze Letter" }).click();

        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        await expect(
            page.getByRole("img", { name: "Original PDF: zahlungserinnerung.pdf page 1" }),
        ).toBeVisible();

        const senderMarker = page.locator('button[data-field="sender"]');
        await expect(senderMarker.first()).toBeVisible();
        await expect(page.locator('button[data-field="amount"]').first()).toBeVisible();

        await page.locator("button", { hasText: "Stadtwerke Musterstadt GmbH" }).click();
        await expect(senderMarker.first().getByText("Sender", { exact: true })).toBeVisible();
    });

    test("extracts all pages from a multi-page text PDF", async ({ page }) => {
        const api = await setupMockExtract(page);

        await gotoApp(page);
        await page.locator("#letter-file").setInputFiles("test-data/multipage_text.pdf");
        await expect(page.getByText("File selected — ready to analyze")).toBeVisible();

        await page.getByRole("button", { name: "Analyze Letter" }).click();

        await expect.poll(() => api.requests.length).toBe(1);
        const letterText = (api.requests[0].letterText ?? "").replace(/\s+/g, " ");
        expect(letterText).toContain("Seite 1 von 3");
        expect(letterText).toContain("Seite 2 von 3");
        expect(letterText).toContain("Seite 3 von 3");
        expect(letterText).toContain("Heizung und Warmwasser");
        expect(letterText).toContain("Zahlung und Einwände");

        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toHaveCount(0);
        for (const pageNumber of [1, 2, 3]) {
            await expect(
                page.getByRole("img", {
                    name: `Original PDF: multipage_text.pdf page ${pageNumber}`,
                }),
            ).toBeVisible();
        }
    });

    test("OCRs all pages of a multi-page scanned PDF", async ({ page }) => {
        test.setTimeout(180_000);
        const api = await setupMockExtract(page);

        await gotoApp(page);
        await page.locator("#letter-file").setInputFiles("test-data/multipage_scan.pdf");
        await expect(page.getByText("File selected — ready to analyze")).toBeVisible();

        await page.getByRole("button", { name: "Analyze Letter" }).click();
        await expect(page.getByRole("status")).toContainText(/Reading page|Scanning page/);

        await expect.poll(() => api.requests.length, { timeout: 150_000 }).toBe(1);
        const letterText = api.requests[0].letterText ?? "";
        expect(letterText.replace(/\s+/g, "").length).toBeGreaterThan(1000);
        expect(letterText).toContain("Seite 1 von 3");
        expect(letterText).toContain("Heizung und Warmwasser");
        expect(letterText).toContain("Seite 3 von 3");

        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toHaveCount(0);
        for (const pageNumber of [1, 2, 3]) {
            await expect(
                page.getByRole("img", {
                    name: `Original PDF: multipage_scan.pdf page ${pageNumber}`,
                }),
            ).toBeVisible();
        }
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
        await expect(page.getByRole("status")).toContainText(/Reading page|Scanning page/);

        await expect.poll(() => api.requests.length, { timeout: 90_000 }).toBe(1);
        const letterText = api.requests[0].letterText ?? "";
        expect(letterText.replace(/\s+/g, "").length).toBeGreaterThan(50);

        await expect(page.getByText(RESULT_STATUS, { exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toHaveCount(0);
    });
});
