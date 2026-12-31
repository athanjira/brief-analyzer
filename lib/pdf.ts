import type { PDFDocumentProxy } from "pdfjs-dist";

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PAGES = 20;
const MAX_TEXT_LENGTH = 20_000;
/** A page with fewer real characters than this is treated as a scan. */
export const MIN_PAGE_CHARS = 50;

export type PdfErrorCode =
    | "INVALID_PDF"
    | "PASSWORD_PROTECTED"
    | "FILE_TOO_LARGE"
    | "TOO_MANY_PAGES"
    | "SCAN_DETECTED"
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

export async function extractPdfText(
    file: File,
    options: {
        onProgress?: (page: number, pageCount: number) => void;
        signal?: AbortSignal;
    } = {},
): Promise<{ text: string; pages: string[]; pageCount: number }> {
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

    let loadingTask: ReturnType<PdfjsModule["getDocument"]> | null = null;
    let pdf: PDFDocumentProxy | null = null;
    const cancel = () => {
        void loadingTask?.destroy().catch(() => undefined);
    };
    signal?.addEventListener("abort", cancel, { once: true });

    try {
        loadingTask = pdfjs.getDocument({
            data: new Uint8Array(await file.arrayBuffer()),
        });
        pdf = await loadingTask.promise;

        if (pdf.numPages > MAX_PAGES) {
            throw new PdfError("TOO_MANY_PAGES", `The PDF has more than ${MAX_PAGES} pages`);
        }

        const pages: string[] = [];
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
            signal?.throwIfAborted();
            onProgress?.(pageNumber, pdf.numPages);

            const page = await pdf.getPage(pageNumber);
            const content = await page.getTextContent();
            const items = content.items.flatMap((item) =>
                "str" in item
                    ? [{ str: item.str, transform: item.transform, hasEOL: item.hasEOL }]
                    : [],
            );
            pages.push(buildPageText(items));
            page.cleanup();
        }

        if (signal?.aborted) {
            signal.throwIfAborted();
        }

        const text = pages.join("\n\n").trim();
        const realChars = text.replace(/\s+/g, "").length;

        if (realChars < MIN_PAGE_CHARS) {
            throw new PdfError(
                "SCAN_DETECTED",
                "This PDF looks like a scan. Scanned PDFs aren't supported yet — please upload a PDF with selectable text or type the text.",
            );
        }

        if (text.length > MAX_TEXT_LENGTH) {
            throw new PdfError(
                "TEXT_TOO_LONG",
                `The letter is longer than ${MAX_TEXT_LENGTH} characters`,
            );
        }

        return { text, pages, pageCount: pdf.numPages };
    } catch (error) {
        if (signal?.aborted) {
            throw signal.reason ?? error;
        }
        if (error instanceof PdfError) throw error;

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
        await loadingTask?.destroy().catch(() => undefined);
    }
}

type PdfjsModule = typeof import("pdfjs-dist");

let pdfjsPromise: Promise<PdfjsModule> | null = null;

function loadPdfjs(): Promise<PdfjsModule> {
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
