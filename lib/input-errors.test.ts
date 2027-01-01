import { describe, expect, it } from "vitest";
import { isInputErrorCode } from "./input-errors";

describe("isInputErrorCode", () => {
    it("treats input-caused PDF and OCR failures as non-retryable", () => {
        for (const code of [
            "INVALID_PDF",
            "PASSWORD_PROTECTED",
            "TOO_MANY_PAGES",
            "SCAN_DETECTED",
            "INVALID_IMAGE",
            "NO_TEXT_FOUND",
            "LOW_QUALITY",
            "FILE_TOO_LARGE",
            "TEXT_TOO_LONG",
        ]) {
            expect(isInputErrorCode(code)).toBe(true);
        }
    });

    it("keeps transient and unknown failures retryable", () => {
        for (const code of ["NETWORK_ERROR", "OCR_FAILED", "PDF_ERROR", "INTERNAL_ERROR", "RATE_LIMITED"]) {
            expect(isInputErrorCode(code)).toBe(false);
        }
    });
});
