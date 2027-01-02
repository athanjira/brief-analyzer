import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { buildPageLayout, type LayoutWord, type PageLayout } from "./layout";
import {
    MAX_FILE_BYTES,
    MAX_IMAGE_DIMENSION,
    MAX_PAGES,
    MAX_TEXT_LENGTH,
    MIN_PAGE_CHARS,
    MIN_PAGE_CONFIDENCE,
} from "./limits";
import { createOcrSession, OcrError, type OcrSession, type OcrWord } from "./ocr";

export { MAX_FILE_BYTES, MIN_PAGE_CHARS } from "./limits";

export function getPdfOcrPageError(
    pageNumber: number,
    text: string,
    confidence: number,
): OcrError | null {
    const pageHasText = text.replace(/\s+/g, "").length > 0;
    if (!pageHasText) return null;
    if (confidence < MIN_PAGE_CONFIDENCE) {
        return new OcrError(
            "LOW_QUALITY",
            `We couldn't read page ${pageNumber} of this PDF clearly. Try uploading a clearer scan or a PDF with selectable text.`,
        );
    }
    return null;
}

export type PdfErrorCode =
    | "INVALID_PDF"
    | "PASSWORD_PROTECTED"
    | "FILE_TOO_LARGE"
    | "TOO_MANY_PAGES"
    | "TEXT_TOO_LONG";

export class PdfError extends Error {
    code: PdfErrorCode;

    constructor(code: PdfErrorCode, message: string) {
        super(message);
        this.name = "PdfError";
        this.code = code;
    }
}

interface TextFragment {
    str: string;
    transform?: number[];
    hasEOL?: boolean;
    width?: number;
    height?: number;
}

/**
 * Rebuilds readable lines from pdf.js text items.
 *
 * Items on the same baseline are joined with a space; a baseline change or
 * `hasEOL` starts a new line.
 */
export function buildPageText(items: TextFragment[]): string {
    const lines: string[] = [];
    let current: string[] = [];
    let currentY: number | null = null;

    const flush = () => {
        const line = current.join(" ").replace(/\s+/g, " ").trim();
        if (line) lines.push(line);
        current = [];
        currentY = null;
    };

    for (const item of items) {
        const text = item.str.replace(/\s+/g, " ").trim();
        const y = typeof item.transform?.[5] === "number" ? item.transform[5] : null;

        if (currentY !== null && y !== null && Math.abs(y - currentY) > 2) {
            flush();
        }

        if (text) {
            current.push(text);
            if (currentY === null) currentY = y;
        }

        if (item.hasEOL) flush();
    }

    flush();
    return lines.join("\n");
}

export interface PdfTextResult {
    text: string;
    pages: string[];
    pageCount: number;
    words: OcrWord[];
    layouts: PageLayout[];
}

async function renderPageToCanvas(
    page: PDFPageProxy,
    signal?: AbortSignal,
): Promise<HTMLCanvasElement> {
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(
        3,
        MAX_IMAGE_DIMENSION / Math.max(baseViewport.width, baseViewport.height),
    );
    const viewport = page.getViewport({ scale: scale > 0 ? scale : 1 });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const context = canvas.getContext("2d");
    if (!context) {
        throw new OcrError("OCR_FAILED", "Your browser could not prepare this PDF page");
    }
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);

    const renderTask = page.render({ canvas, viewport });
    const onAbort = () => renderTask.cancel();
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
        await renderTask.promise;
        signal?.throwIfAborted();
        return canvas;
    } catch (error) {
        canvas.width = 0;
        canvas.height = 0;
        if (signal?.aborted) {
            throw signal.reason ?? error;
        }
        throw new OcrError(
            "OCR_FAILED",
            "Could not read this scanned PDF. Please try again with a clearer scan.",
        );
    } finally {
        signal?.removeEventListener("abort", onAbort);
    }
}

export async function extractPdfText(
    file: File,
    options: {
        onProgress?: (page: number, pageCount: number, ocrProgress?: number) => void;
        signal?: AbortSignal;
    } = {},
): Promise<PdfTextResult> {
    const { onProgress, signal } = options;

    if (file.size > MAX_FILE_BYTES) {
        throw new PdfError(
            "FILE_TOO_LARGE",
            `The PDF is larger than ${MAX_FILE_BYTES / (1024 * 1024)} MB`,
        );
    }

    const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    if (new TextDecoder().decode(header) !== "%PDF-") {
        throw new PdfError("INVALID_PDF", "This file is not a valid PDF");
    }

    signal?.throwIfAborted();
    const pdfjs = await loadPdfjs();
    signal?.throwIfAborted();

    let loadingTask: ReturnType<PdfjsModule["getDocument"]> | null = null;
    let pdf: PDFDocumentProxy | null = null;
    let ocrSession: OcrSession | null = null;
    const cancel = () => {
        void loadingTask?.destroy().catch(() => undefined);
    };
    signal?.addEventListener("abort", cancel, { once: true });

    try {
        loadingTask = pdfjs.getDocument({
            data: new Uint8Array(await file.arrayBuffer()),
        });
        pdf = await loadingTask.promise;
        const pageCount = pdf.numPages;

        if (pageCount > MAX_PAGES) {
            throw new PdfError("TOO_MANY_PAGES", `The PDF has more than ${MAX_PAGES} pages`);
        }

        const pages: string[] = [];
        const layouts: PageLayout[] = [];
        const ocrWords: OcrWord[] = [];

        for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
            signal?.throwIfAborted();
            onProgress?.(pageNumber, pageCount);

            const page = await pdf.getPage(pageNumber);
            try {
                const content = await page.getTextContent();
                const items = content.items.flatMap((item) =>
                    "str" in item
                        ? [
                              {
                                  str: item.str,
                                  transform: item.transform,
                                  hasEOL: item.hasEOL,
                                  width: item.width,
                                  height: item.height,
                              },
                          ]
                        : [],
                );
                const pageText = buildPageText(items);
                const pageRealChars = pageText.replace(/\s+/g, "").length;

                if (pageRealChars >= MIN_PAGE_CHARS) {
                    const viewport = page.getViewport({ scale: 1 });
                    const pageWords: LayoutWord[] = [];
                    for (const item of items) {
                        const itemText = item.str.replace(/\s+/g, " ").trim();
                        if (!itemText || !item.transform) continue;
                        const [vx, vy] = viewport.convertToViewportPoint(
                            item.transform[4],
                            item.transform[5],
                        );
                        const width = item.width ?? 0;
                        const height =
                            item.height ??
                            Math.hypot(item.transform[2] ?? 0, item.transform[3] ?? 0);
                        if (width <= 0 || height <= 0) continue;
                        pageWords.push({
                            text: itemText,
                            rect: {
                                x: vx / viewport.width,
                                y: (vy - height) / viewport.height,
                                width: width / viewport.width,
                                height: height / viewport.height,
                            },
                        });
                    }
                    pages.push(pageText);
                    layouts.push(buildPageLayout(pageText, pageWords));
                    continue;
                }

                onProgress?.(pageNumber, pageCount, 0);
                const canvas = await renderPageToCanvas(page, signal);
                try {
                    if (!ocrSession) {
                        ocrSession = await createOcrSession(signal);
                    }
                    signal?.throwIfAborted();

                    let result;
                    try {
                        result = await ocrSession.recognize(canvas, {
                            onProgress: (progress) => onProgress?.(pageNumber, pageCount, progress),
                        });
                    } catch (error) {
                        if (signal?.aborted) throw signal.reason ?? error;
                        if (error instanceof OcrError) throw error;
                        throw new OcrError(
                            "OCR_FAILED",
                            "Could not read this scanned PDF. Please try again with a clearer scan.",
                        );
                    }

                    const pageError = getPdfOcrPageError(
                        pageNumber,
                        result.text,
                        result.confidence,
                    );
                    if (pageError) throw pageError;

                    pages.push(result.text);
                    layouts.push(result.layout);
                    ocrWords.push(...result.words.map((word) => ({ ...word, page: pageNumber })));
                } finally {
                    canvas.width = 0;
                    canvas.height = 0;
                }
            } finally {
                page.cleanup();
            }
        }

        if (signal?.aborted) {
            signal.throwIfAborted();
        }

        const text = pages.join("\n\n").trim();
        const realChars = text.replace(/\s+/g, "").length;

        if (realChars < MIN_PAGE_CHARS) {
            if (realChars === 0) {
                throw new OcrError("NO_TEXT_FOUND", "No text was found in this PDF.");
            }
            throw new OcrError(
                "LOW_QUALITY",
                "We couldn't read this scanned PDF clearly. Try uploading a clearer scan or a PDF with selectable text.",
            );
        }

        if (text.length > MAX_TEXT_LENGTH) {
            throw new PdfError(
                "TEXT_TOO_LONG",
                `The letter is longer than ${MAX_TEXT_LENGTH} characters`,
            );
        }

        return { text, pages, pageCount, words: ocrWords, layouts };
    } catch (error) {
        if (signal?.aborted) {
            throw signal.reason ?? error;
        }
        if (error instanceof PdfError || error instanceof OcrError) throw error;

        const name = error instanceof Error ? error.name : "";
        if (name === "PasswordException") {
            throw new PdfError(
                "PASSWORD_PROTECTED",
                "This PDF is password protected. Remove the password and try again.",
            );
        }
        throw new PdfError("INVALID_PDF", "Could not read this PDF. The file may be damaged.");
    } finally {
        signal?.removeEventListener("abort", cancel);
        await ocrSession?.terminate();
        await loadingTask?.destroy().catch(() => undefined);
    }
}

type PdfjsModule = typeof import("pdfjs-dist");

let pdfjsPromise: Promise<PdfjsModule> | null = null;

export function loadPdfjs(): Promise<PdfjsModule> {
    if (!pdfjsPromise) {
        pdfjsPromise = import("pdfjs-dist").then((pdfjs) => {
            if (typeof window !== "undefined") {
                pdfjs.GlobalWorkerOptions.workerSrc = new URL(
                    "pdfjs-dist/build/pdf.worker.min.mjs",
                    import.meta.url,
                ).toString();
            }
            return pdfjs;
        });
    }
    return pdfjsPromise;
}
