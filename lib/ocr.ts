import { type OcrErrorCode } from "./ocr-errors";
import { MAX_FILE_BYTES } from "./pdf";

export const MAX_TEXT_LENGTH = 20_000;
export const MIN_PAGE_CHARS = 50;
export const MIN_PAGE_CONFIDENCE = 60;
export const LOW_WORD_CONFIDENCE = 75;

const MAX_IMAGE_DIMENSION = 2400;

export class OcrError extends Error {
    code: OcrErrorCode;

    constructor(code: OcrErrorCode, message: string) {
        super(message);
        this.name = "OcrError";
        this.code = code;
    }
}

export interface OcrWord {
    text: string;
    confidence: number;
}

export interface OcrResult {
    text: string;
    words: OcrWord[];
    confidence: number;
}

export interface OcrOptions {
    onProgress?: (progress: number) => void;
    signal?: AbortSignal;
}

const PHOTO_TIPS =
    "Try again with good lighting, hold the camera steady, keep the page flat, and fill the frame with the letter.";

export function detectImageType(bytes: Uint8Array): "jpeg" | "png" | null {
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        return "jpeg";
    }
    if (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
    ) {
        return "png";
    }
    return null;
}

export function cleanOcrText(raw: string): string {
    return raw
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((line) => line.replace(/[ \t]+/g, " ").trim())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

export function meanWordConfidence(words: OcrWord[]): number {
    let total = 0;
    let weight = 0;

    for (const word of words) {
        const length = word.text.replace(/\s+/g, "").length;
        if (length === 0) continue;
        total += word.confidence * length;
        weight += length;
    }

    return weight > 0 ? total / weight : 0;
}

export function getOcrQualityIssue(
    text: string,
    confidence: number,
): "NO_TEXT_FOUND" | "LOW_QUALITY" | null {
    const realChars = text.replace(/\s+/g, "").length;
    if (realChars === 0) return "NO_TEXT_FOUND";
    if (realChars < MIN_PAGE_CHARS || confidence < MIN_PAGE_CONFIDENCE) return "LOW_QUALITY";
    return null;
}

type TesseractModule = typeof import("tesseract.js");
type TesseractWorker = Awaited<ReturnType<TesseractModule["createWorker"]>>;
type TesseractPage = Awaited<ReturnType<TesseractWorker["recognize"]>>["data"];

async function loadTesseract(): Promise<TesseractModule> {
    const mod = await import("tesseract.js");
    return (mod as unknown as { default?: TesseractModule }).default ?? mod;
}

function collectWords(page: TesseractPage): OcrWord[] {
    const words: OcrWord[] = [];

    for (const block of page.blocks ?? []) {
        for (const paragraph of block.paragraphs ?? []) {
            for (const line of paragraph.lines ?? []) {
                for (const word of line.words ?? []) {
                    const text = word.text.trim();
                    if (!text || typeof word.confidence !== "number") continue;
                    words.push({ text, confidence: word.confidence });
                }
            }
        }
    }

    return words;
}

async function prepareImage(file: File): Promise<HTMLCanvasElement> {
    const url = URL.createObjectURL(file);

    try {
        const image = new Image();
        image.src = url;
        await image.decode();

        const width = image.naturalWidth;
        const height = image.naturalHeight;
        if (!width || !height) {
            throw new OcrError("INVALID_IMAGE", "This photo could not be opened");
        }

        const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(width, height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));

        const context = canvas.getContext("2d");
        if (!context) {
            throw new OcrError("OCR_FAILED", "Your browser could not prepare this photo");
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas;
    } catch (error) {
        if (error instanceof OcrError) throw error;
        throw new OcrError("INVALID_IMAGE", "This photo could not be opened");
    } finally {
        URL.revokeObjectURL(url);
    }
}

export async function extractImageText(file: File, options: OcrOptions = {}): Promise<OcrResult> {
    const { onProgress, signal } = options;

    if (file.size > MAX_FILE_BYTES) {
        throw new OcrError(
            "FILE_TOO_LARGE",
            `The photo is larger than ${MAX_FILE_BYTES / (1024 * 1024)} MB`,
        );
    }

    const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    if (!detectImageType(header)) {
        throw new OcrError("INVALID_IMAGE", "This file is not a valid JPEG or PNG photo");
    }

    signal?.throwIfAborted();
    const canvas = await prepareImage(file);
    signal?.throwIfAborted();

    const tesseract = await loadTesseract();
    let worker: TesseractWorker | null = null;
    const cancel = () => {
        void worker?.terminate().catch(() => undefined);
    };
    signal?.addEventListener("abort", cancel, { once: true });

    try {
        onProgress?.(0);
        worker = await tesseract.createWorker("deu", tesseract.OEM.LSTM_ONLY, {
            workerPath: "/tesseract/worker.min.js",
            corePath: "/tesseract",
            langPath: "/tessdata",
            logger: (message) => {
                if (message.status === "recognizing text" && typeof message.progress === "number") {
                    onProgress?.(Math.min(1, Math.max(0, message.progress)));
                }
            },
        });
        signal?.throwIfAborted();

        const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
        signal?.throwIfAborted();

        const text = cleanOcrText(data.text ?? "");
        const words = collectWords(data);
        const confidence = words.length > 0 ? meanWordConfidence(words) : data.confidence ?? 0;
        const qualityIssue = getOcrQualityIssue(text, confidence);

        if (qualityIssue === "NO_TEXT_FOUND") {
            throw new OcrError("NO_TEXT_FOUND", `No text was found in this photo. ${PHOTO_TIPS}`);
        }
        if (qualityIssue === "LOW_QUALITY") {
            throw new OcrError("LOW_QUALITY", `We couldn't read this photo clearly. ${PHOTO_TIPS}`);
        }
        if (text.length > MAX_TEXT_LENGTH) {
            throw new OcrError(
                "TEXT_TOO_LONG",
                `The letter is longer than ${MAX_TEXT_LENGTH} characters`,
            );
        }

        return { text, words, confidence };
    } catch (error) {
        if (signal?.aborted) {
            throw signal.reason ?? error;
        }
        if (error instanceof OcrError) throw error;
        throw new OcrError(
            "OCR_FAILED",
            "Could not read this photo. Please try again with a clearer photo.",
        );
    } finally {
        signal?.removeEventListener("abort", cancel);
        await worker?.terminate().catch(() => undefined);
    }
}
