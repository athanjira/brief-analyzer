const INPUT_ERROR_CODES = new Set<string>([
    // PDF (PdfErrorCode)
    "INVALID_PDF",
    "PASSWORD_PROTECTED",
    "TOO_MANY_PAGES",
    "SCAN_DETECTED",
    // OCR (OcrErrorCode)
    "INVALID_IMAGE",
    "NO_TEXT_FOUND",
    "LOW_QUALITY",
    // Shared by both: retrying the same file cannot help
    "FILE_TOO_LARGE",
    "TEXT_TOO_LONG",
]);

export function isInputErrorCode(code: string): boolean {
    return INPUT_ERROR_CODES.has(code);
}
