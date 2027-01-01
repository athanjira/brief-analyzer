import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { gotoApp, setupMockExtract } from "./helpers";

test.describe("file selection statuses", () => {
    test("shows per-file status, collapses the textarea, and lets the user fix or switch to text", async ({
        page,
    }) => {
        await setupMockExtract(page);
        await gotoApp(page);
        await expect(page.locator("#letter-textarea")).toBeVisible();

        await page.locator("#letter-file").setInputFiles([
            {
                name: "termin.jpg",
                mimeType: "image/jpeg",
                buffer: readFileSync("test-data/termin.jpg"),
            },
            { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") },
        ]);

        // Textarea collapses once files are selected.
        await expect(page.locator("#letter-textarea")).toHaveCount(0);

        await expect(page.getByText("termin.jpg")).toBeVisible();
        await expect(page.getByText("notes.txt")).toBeVisible();
        await expect(page.getByText("Ready", { exact: true })).toBeVisible();
        await expect(page.getByText(/Unsupported file type/)).toBeVisible();
        await expect(page.getByText("Fix the highlighted file(s) before analyzing.")).toBeVisible();

        const analyzeButton = page.getByRole("button", { name: "Analyze Letter" });
        await expect(analyzeButton).toBeDisabled();

        // Expanding the paste field brings the textarea back without losing the file list.
        const pasteToggle = page.getByRole("button", { name: "Paste a letter instead" });
        await expect(pasteToggle).toHaveAttribute("aria-expanded", "false");
        await pasteToggle.click();
        await expect(page.locator("#letter-textarea")).toBeVisible();
        await expect(page.getByRole("button", { name: "Hide text field" })).toHaveAttribute(
            "aria-expanded",
            "true",
        );
        await expect(page.getByText("termin.jpg")).toBeVisible();
        await page.getByRole("button", { name: "Hide text field" }).click();
        await expect(page.locator("#letter-textarea")).toHaveCount(0);

        // Removing the invalid file leaves the valid one ready to submit.
        await page.getByRole("button", { name: "Remove notes.txt" }).click();
        await expect(page.getByText(/Unsupported file type/)).toHaveCount(0);
        await expect(page.getByText("File selected — ready to analyze")).toBeVisible();
        await expect(analyzeButton).toBeEnabled();
    });
});
