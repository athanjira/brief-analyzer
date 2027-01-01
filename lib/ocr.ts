import { convertHeicToJpeg, isHeicFile } from "./heic";
import { buildPageLayout, type PageLayout, type Rect } from "./layout";
import { type OcrErrorCode } from "./ocr-errors";
import {
    MAX_FILE_BYTES,
    MAX_IMAGE_DIMENSION,
    MAX_TEXT_LENGTH,
    MIN_PAGE_CHARS,
    MIN_PAGE_CONFIDENCE,
} from "./limits";

export {
    LOW_WORD_CONFIDENCE,
    MAX_TEXT_LENGTH,
    MIN_PAGE_CHARS,
    MIN_PAGE_CONFIDENCE,
} from "./limits";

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
    rect?: Rect;
    page?: number;
}

export interface OcrResult {
    text: string;
    words: OcrWord[];
    confidence: number;
    layout: PageLayout;
}

export interface OcrOptions {
    onProgress?: (progress: number) => void;
    signal?: AbortSignal;
}

export interface OcrSession {
    recognize(
        canvas: HTMLCanvasElement,
        options?: { onProgress?: (progress: number) => void },
    ): Promise<OcrResult>;
    terminate(): Promise<void>;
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

function collectWords(page: TesseractPage, width: number, height: number): OcrWord[] {
    const words: OcrWord[] = [];

    for (const block of page.blocks ?? []) {
        for (const paragraph of block.paragraphs ?? []) {
            for (const line of paragraph.lines ?? []) {
                for (const word of line.words ?? []) {
                    const text = word.text.trim();
                    if (!text || typeof word.confidence !== "number") continue;

                    const bbox = word.bbox;
                    let rect: Rect | undefined;
                    if (
                        bbox &&
                        width > 0 &&
                        height > 0 &&
                        typeof bbox.x0 === "number" &&
                        typeof bbox.y0 === "number" &&
                        typeof bbox.x1 === "number" &&
                        typeof bbox.y1 === "number"
                    ) {
                        const x = Math.max(0, Math.min(1, bbox.x0 / width));
                        const y = Math.max(0, Math.min(1, bbox.y0 / height));
                        const right = Math.max(0, Math.min(1, bbox.x1 / width));
                        const bottom = Math.max(0, Math.min(1, bbox.y1 / height));
                        rect = { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
                    }

                    words.push({ text, confidence: word.confidence, rect });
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

export async function createOcrSession(signal?: AbortSignal): Promise<OcrSession> {
    const tesseract = await loadTesseract();
    signal?.throwIfAborted();

    let progressListener: ((progress: number) => void) | undefined;

    const worker = await tesseract.createWorker("deu", tesseract.OEM.LSTM_ONLY, {
        workerPath: "/tesseract/worker.min.js",
        corePath: "/tesseract",
        langPath: "/tessdata",
        logger: (message) => {
            if (message.status === "recognizing text" && typeof message.progress === "number") {
                progressListener?.(Math.min(1, Math.max(0, message.progress)));
            }
        },
    });

    const cancel = () => {
        void worker.terminate().catch(() => undefined);
    };
    signal?.addEventListener("abort", cancel, { once: true });

    const terminate = async () => {
        signal?.removeEventListener("abort", cancel);
        await worker.terminate().catch(() => undefined);
    };

    try {
        signal?.throwIfAborted();
    } catch (error) {
        await terminate();
        throw error;
    }

    return {
        async recognize(canvas, options = {}) {
            progressListener = options.onProgress;
            options.onProgress?.(0);
            try {
                signal?.throwIfAborted();
                const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
                signal?.throwIfAborted();
                const text = cleanOcrText(data.text ?? "");
                const words = collectWords(data, canvas.width, canvas.height);
                const confidence =
                    words.length > 0 ? meanWordConfidence(words) : data.confidence ?? 0;
                const layout = buildPageLayout(
                    text,
                    words.flatMap((word) =>
                        word.rect
                            ? [{ text: word.text, rect: word.rect, confidence: word.confidence }]
                            : [],
                    ),
                );
                return { text, words, confidence, layout };
            } finally {
                progressListener = undefined;
            }
        },
        terminate,
    };
}

export interface OcrPagesOptions {
    onProgress?: (page: number, pageCount: number, progress: number) => void;
    signal?: AbortSignal;
}

export interface OcrPagesResult {
    text: string;
    pages: string[];
    words: OcrWord[];
    confidence: number;
    layouts: PageLayout[];
    files: File[];
}

export async function extractImagePages(
    files: File[],
    options: OcrPagesOptions = {},
): Promise<OcrPagesResult> {
    const { onProgress, signal } = options;
    const multiple = files.length > 1;
    const noun = multiple ? "these photos" : "this photo";

    if (files.length === 0) {
        throw new OcrError("INVALID_IMAGE", "No photos selected");
    }

    let session: OcrSession | null = null;
    const pages: string[] = [];
    const words: OcrWord[] = [];
    const layouts: PageLayout[] = [];
    const processedFiles: File[] = [];

    try {
        for (let index = 0; index < files.length; index++) {
            const file = files[index];
            const pageNumber = index + 1;
            signal?.throwIfAborted();

            if (file.size > MAX_FILE_BYTES) {
                throw new OcrError(
                    "FILE_TOO_LARGE",
                    multiple
                        ? `Page ${pageNumber} is larger than ${MAX_FILE_BYTES / (1024 * 1024)} MB`
                        : `The photo is larger than ${MAX_FILE_BYTES / (1024 * 1024)} MB`,
                );
            }

            let imageFile = file;
            if (isHeicFile(file)) {
                try {
                    imageFile = await convertHeicToJpeg(file);
                } catch (error) {
                    if (signal?.aborted) throw signal.reason ?? error;
                    throw new OcrError(
                        "INVALID_IMAGE",
                        multiple
                            ? `Page ${pageNumber} could not be converted from HEIC`
                            : "This HEIC photo could not be converted",
                    );
                }
                signal?.throwIfAborted();
            }

            const header = new Uint8Array(await imageFile.slice(0, 8).arrayBuffer());
            if (!detectImageType(header)) {
                throw new OcrError(
                    "INVALID_IMAGE",
                    multiple
                        ? `Page ${pageNumber} is not a valid JPEG, PNG, or HEIC photo`
                        : "This file is not a valid JPEG, PNG, or HEIC photo",
                );
            }

            processedFiles.push(imageFile);
            signal?.throwIfAborted();
            const canvas = await prepareImage(imageFile);
            try {
                signal?.throwIfAborted();
                onProgress?.(pageNumber, files.length, 0);
                if (!session) session = await createOcrSession(signal);
                signal?.throwIfAborted();

                const result = await session.recognize(canvas, {
                    onProgress: (progress) => onProgress?.(pageNumber, files.length, progress),
                });
                signal?.throwIfAborted();

                pages.push(result.text);
                words.push(...result.words.map((word) => ({ ...word, page: index })));
                layouts.push(result.layout);
            } finally {
                canvas.width = 0;
                canvas.height = 0;
            }
        }

        const text = pages.join("\n\n").trim();
        const confidence = words.length > 0 ? meanWordConfidence(words) : 0;
        const qualityIssue = getOcrQualityIssue(text, confidence);

        if (qualityIssue === "NO_TEXT_FOUND") {
            throw new OcrError("NO_TEXT_FOUND", `No text was found in ${noun}. ${PHOTO_TIPS}`);
        }
        if (qualityIssue === "LOW_QUALITY") {
            throw new OcrError("LOW_QUALITY", `We couldn't read ${noun} clearly. ${PHOTO_TIPS}`);
        }
        if (text.length > MAX_TEXT_LENGTH) {
            throw new OcrError(
                "TEXT_TOO_LONG",
                `The letter is longer than ${MAX_TEXT_LENGTH} characters`,
            );
        }

        return { text, pages, words, confidence, layouts, files: processedFiles };
    } catch (error) {
        if (signal?.aborted) {
            throw signal.reason ?? error;
        }
        if (error instanceof OcrError) throw error;
        throw new OcrError(
            "OCR_FAILED",
            multiple
                ? "Could not read these photos. Please try again with clearer photos."
                : "Could not read this photo. Please try again with a clearer photo.",
        );
    } finally {
        await session?.terminate();
    }
}

export async function extractImageText(file: File, options: OcrOptions = {}): Promise<OcrResult> {
    const { text, words, confidence, layouts } = await extractImagePages([file], {
        signal: options.signal,
        onProgress: (_page, _pageCount, progress) => options.onProgress?.(progress),
    });
    return { text, words, confidence, layout: layouts[0] };
}
