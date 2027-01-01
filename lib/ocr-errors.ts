export const OCR_ERROR_CODES = [
    "FILE_TOO_LARGE",
    "INVALID_IMAGE",
    "OCR_FAILED",
    "NO_TEXT_FOUND",
    "LOW_QUALITY",
    "TEXT_TOO_LONG",
] as const;

export type OcrErrorCode = (typeof OCR_ERROR_CODES)[number];

export function isOcrErrorCode(code: string): code is OcrErrorCode {
    return (OCR_ERROR_CODES as readonly string[]).includes(code);
}
