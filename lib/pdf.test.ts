import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OcrError } from "./ocr";
import {
    MIN_PAGE_CHARS,
    PdfError,
    buildPageText,
    extractPdfText,
    getPdfOcrPageError,
} from "./pdf";

function fixture(name: string): File {
    const bytes = readFileSync(join(__dirname, "..", "test-data", name));
    return new File([bytes], name, { type: "application/pdf" });
}

describe("buildPageText", () => {
    it("joins fragments on the same baseline and breaks lines on baseline changes", () => {
        const text = buildPageText([
            { str: "Musterstraße", transform: [1, 0, 0, 1, 10, 100], hasEOL: false },
            { str: "1 · 00000 Musterstadt", transform: [1, 0, 0, 1, 80, 100], hasEOL: true },
            { str: "Betrag: 84,20 €", transform: [1, 0, 0, 1, 10, 80], hasEOL: true },
        ]);

        expect(text).toBe("Musterstraße 1 · 00000 Musterstadt\nBetrag: 84,20 €");
    });

    it("ignores empty fragments and collapses whitespace", () => {
        const text = buildPageText([
            { str: "  Hallo  ", transform: [1, 0, 0, 1, 10, 100], hasEOL: false },
            { str: "   ", transform: [1, 0, 0, 1, 50, 100], hasEOL: false },
            { str: "Welt", transform: [1, 0, 0, 1, 90, 100], hasEOL: true },
        ]);

        expect(text).toBe("Hallo Welt");
    });
});

describe("getPdfOcrPageError", () => {
    it("rejects a blurry OCR page and names the page number", () => {
        const error = getPdfOcrPageError(2, "Some scanned text on page two", 40);

        expect(error).toBeInstanceOf(OcrError);
        expect(error?.code).toBe("LOW_QUALITY");
        expect(error?.message).toContain("page 2");
    });

    it("accepts a crisp short page such as a sign-off", () => {
        const error = getPdfOcrPageError(
            3,
            "Mit freundlichen Grüßen, Anna Müller",
            95,
        );

        expect(error).toBeNull();
    });

    it("accepts a blank back page", () => {
        const error = getPdfOcrPageError(4, "  \n", 0);

        expect(error).toBeNull();
    });
});

describe("extractPdfText", () => {
    it("extracts text from a text PDF", async () => {
        const result = await extractPdfText(fixture("zahlungserinnerung.pdf"));

        expect(result.pageCount).toBeGreaterThan(0);
        expect(result.pages).toHaveLength(result.pageCount);
        expect(result.text.replace(/\s+/g, "").length).toBeGreaterThanOrEqual(MIN_PAGE_CHARS);
    });

    it("reports page progress", async () => {
        const progress: Array<[number, number]> = [];
        await extractPdfText(fixture("zahlungserinnerung.pdf"), {
            onProgress: (page, total) => progress.push([page, total]),
        });

        expect(progress.length).toBeGreaterThan(0);
        expect(progress[0][0]).toBe(1);
        expect(progress[progress.length - 1][0]).toBe(progress[0][1]);
    });

    it("rejects files that are not PDFs", async () => {
        const file = new File(["hello"], "notes.txt", { type: "text/plain" });

        await expect(extractPdfText(file)).rejects.toMatchObject({
            code: "INVALID_PDF",
        });
    });

    it("rejects files above the size limit", async () => {
        const file = new File([new Uint8Array(21 * 1024 * 1024)], "big.pdf", {
            type: "application/pdf",
        });

        await expect(extractPdfText(file)).rejects.toBeInstanceOf(PdfError);
        await expect(extractPdfText(file)).rejects.toMatchObject({
            code: "FILE_TOO_LARGE",
        });
    });

    it("stops when the signal is already aborted", async () => {
        const controller = new AbortController();
        controller.abort(new DOMException("Stopped", "AbortError"));

        await expect(
            extractPdfText(fixture("zahlungserinnerung.pdf"), { signal: controller.signal }),
        ).rejects.toMatchObject({ name: "AbortError" });
    });
});
