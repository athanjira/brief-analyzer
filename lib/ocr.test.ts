import { describe, expect, it } from "vitest";
import {
    OcrError,
    cleanOcrText,
    detectImageType,
    extractImageText,
    getOcrQualityIssue,
    meanWordConfidence,
} from "./ocr";

const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe("detectImageType", () => {
    it("recognizes JPEG and PNG magic bytes", () => {
        expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
        expect(detectImageType(PNG_HEADER)).toBe("png");
    });

    it("rejects other files", () => {
        expect(detectImageType(new TextEncoder().encode("%PDF-"))).toBeNull();
    });
});

describe("cleanOcrText", () => {
    it("collapses spaces, trims lines and limits blank lines", () => {
        expect(cleanOcrText("  Hallo   Welt \r\n\r\n\r\n  Zweite\tZeile  ")).toBe(
            "Hallo Welt\n\nZweite Zeile",
        );
    });
});

describe("meanWordConfidence", () => {
    it("weights words by their length", () => {
        const confidence = meanWordConfidence([
            { text: "a", confidence: 10 },
            { text: "letter", confidence: 90 },
        ]);

        expect(confidence).toBeCloseTo((10 + 90 * 6) / 7);
    });

    it("returns zero without words", () => {
        expect(meanWordConfidence([])).toBe(0);
    });
});

describe("getOcrQualityIssue", () => {
    const text = "Dies ist ein ausreichend langer Brief mit genug echtem Text fuer die Qualitaetspruefung.";

    it("flags missing text", () => {
        expect(getOcrQualityIssue("  \n ", 90)).toBe("NO_TEXT_FOUND");
    });

    it("flags too few characters", () => {
        expect(getOcrQualityIssue("Kurzer Text", 95)).toBe("LOW_QUALITY");
    });

    it("flags low confidence", () => {
        expect(getOcrQualityIssue(text, 50)).toBe("LOW_QUALITY");
    });

    it("accepts readable text", () => {
        expect(getOcrQualityIssue(text, 80)).toBeNull();
    });
});

describe("extractImageText", () => {
    it("rejects files above the size limit", async () => {
        const file = new File([new Uint8Array(21 * 1024 * 1024)], "big.jpg", {
            type: "image/jpeg",
        });

        await expect(extractImageText(file)).rejects.toBeInstanceOf(OcrError);
        await expect(extractImageText(file)).rejects.toMatchObject({
            code: "FILE_TOO_LARGE",
        });
    });

    it("rejects non-image files", async () => {
        const file = new File(["hello"], "notes.jpg", { type: "image/jpeg" });

        await expect(extractImageText(file)).rejects.toMatchObject({
            code: "INVALID_IMAGE",
        });
    });

    it("stops when the signal is already aborted", async () => {
        const controller = new AbortController();
        controller.abort(new DOMException("Stopped", "AbortError"));
        const file = new File([PNG_HEADER], "photo.png", { type: "image/png" });

        await expect(
            extractImageText(file, { signal: controller.signal }),
        ).rejects.toMatchObject({ name: "AbortError" });
    });
});
