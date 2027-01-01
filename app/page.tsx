"use client";

import { useMemo, useRef, useState } from "react";
import PixelEnvelope from "@/components/pixel-envelope";
import PixelLoader from "@/components/pixel-loader";
import { InputLetterForm } from "@/components/input-letter-form";
import { LetterResultComponent } from "@/components/letter-result";
import { ErrorDisplay } from "@/components/error-display";
import type { PageLayout } from "@/lib/layout";
import { PdfError, extractPdfText } from "@/lib/pdf";
import { OcrError, extractImagePages, type OcrWord } from "@/lib/ocr";
import { isInputErrorCode } from "@/lib/input-errors";
import { applyOcrReview } from "@/lib/ocr-review";
import type { LetterResult, Letter } from "@/lib/schema";

type RequestState =
    | { status: "ready" }
    | { status: "processing"; message: string }
    | { status: "done"; result: LetterResult }
    | { status: "error"; code?: string; statusCode?: number; message: string; retryAfterSeconds?: number };

type LastInput =
    | { source: "text"; text: string }
    | { source: "pdf"; file: File }
    | { source: "image"; files: File[] };

export default function Home() {
    const [requestState, setRequestState] = useState<RequestState>({ status: "ready" });
    const [letterText, setLetterText] = useState("");
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [lastInput, setLastInput] = useState<LastInput | null>(null);
    const [sourceLayout, setSourceLayout] = useState<PageLayout[] | null>(null);
    const abortRef = useRef<AbortController | null>(null);

    const runExtraction = async (
        text: string,
        controller: AbortController,
        ocrWords?: OcrWord[],
    ) => {
        setRequestState({ status: "processing", message: "Extracting and analyzing letter..." });

        try {
            const response = await fetch("/api/extract-letter", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ letterText: text }),
                signal: controller.signal,
            });

            const data = await response.json().catch(() => null);

            if (!response.ok) {
                const retryAfterHeader = response.headers.get("Retry-After") || data?.error?.details?.retryAfter;
                const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : undefined;
                setRequestState({
                    status: "error",
                    code: data?.error?.code || "API_ERROR",
                    statusCode: response.status,
                    message:
                        data?.error?.message ||
                        response.statusText ||
                        "An unexpected error occurred",
                    retryAfterSeconds:
                        retryAfterSeconds !== undefined && Number.isFinite(retryAfterSeconds)
                            ? retryAfterSeconds
                            : undefined,
                });
                return;
            }

            const result = data as LetterResult;
            setRequestState({
                status: "done",
                result: ocrWords?.length ? applyOcrReview(result, ocrWords) : result,
            });
        } catch (err: unknown) {
            if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
                setRequestState({ status: "ready" });
                return;
            }
            setRequestState({
                status: "error",
                code: "NETWORK_ERROR",
                message: "Couldn't reach the server. Check your connection and try again.",
            });
        } finally {
            if (abortRef.current === controller) abortRef.current = null;
        }
    };

    const handleSubmitLetter = async (text: string) => {
        setLastInput({ source: "text", text });
        setSourceLayout(null);
        setLetterText(text);
        const controller = new AbortController();
        abortRef.current = controller;
        await runExtraction(text, controller);
    };

    const handleSubmitPdf = async (file: File) => {
        setLastInput({ source: "pdf", file });
        setSourceLayout(null);
        const controller = new AbortController();
        abortRef.current = controller;
        setRequestState({ status: "processing", message: "Reading PDF..." });

        try {
            const { text, words, layouts } = await extractPdfText(file, {
                signal: controller.signal,
                onProgress: (page, pageCount, ocrProgress) =>
                    setRequestState({
                        status: "processing",
                        message:
                            ocrProgress === undefined
                                ? `Reading page ${page} of ${pageCount}…`
                                : `Scanning page ${page} of ${pageCount}… ${Math.round(ocrProgress * 100)}%`,
                    }),
            });
            if (controller.signal.aborted) return;
            setLetterText(text);
            setSourceLayout(layouts);
            await runExtraction(text, controller, words);
        } catch (error) {
            if (
                controller.signal.aborted ||
                (error instanceof Error && error.name === "AbortError")
            ) {
                setRequestState({ status: "ready" });
                return;
            }
            setRequestState({
                status: "error",
                code:
                    error instanceof PdfError || error instanceof OcrError
                        ? error.code
                        : "PDF_ERROR",
                message:
                    error instanceof Error ? error.message : "Could not read this PDF",
            });
        } finally {
            if (abortRef.current === controller) abortRef.current = null;
        }
    };

    const handleSubmitImage = async (files: File[]) => {
        setLastInput({ source: "image", files });
        setSourceLayout(null);
        const controller = new AbortController();
        abortRef.current = controller;
        const multiple = files.length > 1;
        setRequestState({
            status: "processing",
            message: multiple ? "Reading photos…" : "Reading photo…",
        });

        try {
            const { text, words, layouts, files: processedFiles } = await extractImagePages(files, {
                signal: controller.signal,
                onProgress: (page, pageCount, progress) => {
                    if (controller.signal.aborted) return;
                    setRequestState({
                        status: "processing",
                        message:
                            pageCount > 1
                                ? `Reading photo ${page} of ${pageCount}… ${Math.round(progress * 100)}%`
                                : `Reading photo… ${Math.round(progress * 100)}%`,
                    });
                },
            });
            if (controller.signal.aborted) return;
            setLastInput({ source: "image", files: processedFiles });
            setLetterText(text);
            setSourceLayout(layouts);
            await runExtraction(text, controller, words);
        } catch (error) {
            if (
                controller.signal.aborted ||
                (error instanceof Error && error.name === "AbortError")
            ) {
                setRequestState({ status: "ready" });
                return;
            }
            setRequestState({
                status: "error",
                code: error instanceof OcrError ? error.code : "OCR_ERROR",
                message: error instanceof Error ? error.message : "Could not read this photo",
            });
        } finally {
            if (abortRef.current === controller) abortRef.current = null;
        }
    };

    const handleStop = () => {
        if (abortRef.current) {
            abortRef.current.abort();
            abortRef.current = null;
        }
        setRequestState({ status: "ready" });
    };

    const handleStartAgain = () => {
        if (abortRef.current) {
            abortRef.current.abort();
            abortRef.current = null;
        }
        const extractionFailed = requestState.status === "done" && requestState.result.data === null;
        setRequestState({ status: "ready" });
        setLastInput(null);
        setSelectedFiles([]);
        setSourceLayout(null);
        if (!extractionFailed) setLetterText("");
    };

    const handleUpdateField = (field: keyof Letter, value: string | number | null) => {
        if (requestState.status !== "done") return;

        const currentResult = requestState.result;
        const updatedData = currentResult.data ? { ...currentResult.data, [field]: value } : null;
        const updatedReasons = currentResult.reasons.filter((r) => r.field !== field);
        const updatedUnverified = currentResult.unverified.filter((f) => f !== field);
        const newStatus: "success" | "need_review" =
            updatedReasons.length === 0 && updatedUnverified.length === 0 ? "success" : "need_review";

        const newResult: LetterResult = {
            ...currentResult,
            status: newStatus,
            data: updatedData,
            reasons: updatedReasons,
            unverified: updatedUnverified,
        } as LetterResult;

        setRequestState({
            status: "done",
            result: newResult,
        });
    };

    const isInputError =
        requestState.status === "error" && isInputErrorCode(requestState.code || "API_ERROR");
    const originalFiles = useMemo(() => {
        if (!lastInput || lastInput.source === "text") return [];
        return lastInput.source === "pdf" ? [lastInput.file] : lastInput.files;
    }, [lastInput]);
    const originalFileType =
        lastInput && lastInput.source !== "text" ? lastInput.source : undefined;

    return (
        <div className="flex min-h-screen flex-col bg-[#DCE5EE] font-sans text-zinc-900">
            {/* Header */}
            <header className="px-6 py-5">
                <div className="mx-auto flex max-w-5xl items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <span
                            className="flex h-9 w-9 items-center justify-center bg-[#1D3557] text-sm font-bold text-white"
                            style={{
                                clipPath:
                                    "polygon(4px 0, calc(100% - 4px) 0, calc(100% - 4px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 4px), 0 calc(100% - 4px), 0 4px, 4px 4px)",
                            }}
                        >
                            BA
                        </span>
                        <div className="leading-tight">
                            <h1 className="font-heading text-lg font-normal tracking-tight text-[#1D3557]">Brief Analyzer</h1>
                            <p className="text-xs text-zinc-600">Extract & review official letters</p>
                        </div>
                    </div>
                </div>
            </header>

            <main className="flex-1 px-4 pt-8 pb-5 sm:px-6">
                <PixelEnvelope animate>
                    {/* Hero Section when ready */}
                    {requestState.status === "ready" && (
                        <div className="flex flex-col items-center text-center gap-2 mb-8">
                            <h2 className="font-heading text-2xl font-normal tracking-tight sm:text-3xl text-[#1D3557]">
                                Extract and Verify Letter Details
                            </h2>
                            <p className="text-sm text-zinc-600 max-w-md">
                                Paste any official notice, invoice, or formal letter to automatically extract key details, dates, amounts, and actions.
                            </p>
                        </div>
                    )}

                    {/* Error Display */}
                    {requestState.status === "error" && (
                        <ErrorDisplay
                            error={{
                                status: requestState.statusCode,
                                code: requestState.code || "API_ERROR",
                                message: requestState.message,
                                retryAfter: requestState.retryAfterSeconds ? String(requestState.retryAfterSeconds) : undefined,
                                source: lastInput?.source,
                            }}
                            onRetry={() => {
                                if (isInputError) {
                                    setLastInput(null);
                                    setSelectedFiles([]);
                                    setRequestState({ status: "ready" });
                                    return;
                                }
                                if (lastInput?.source === "pdf") handleSubmitPdf(lastInput.file);
                                else if (lastInput?.source === "image") handleSubmitImage(lastInput.files);
                                else if (lastInput?.source === "text") handleSubmitLetter(lastInput.text);
                            }}
                            retryLabel={isInputError ? "Try another file" : "Try Again"}
                            onDismiss={() => setRequestState({ status: "ready" })}
                        />
                    )}

                    {/* Processing State with Stop Button */}
                    {requestState.status === "processing" && (
                        <div className="relative w-full">
                            <PixelLoader />
                            <button
                                type="button"
                                onClick={handleStop}
                                className="px-shadow absolute bottom-0 left-1/2 -translate-x-1/2 bg-[#FFFDF7] px-4 py-2 text-xs font-medium text-[#0F1F38] transition-colors hover:bg-[#DCE5EE]"
                            >
                                Stop
                            </button>
                        </div>
                    )}

                    {/* Ready State */}
                    {requestState.status === "ready" && (
                        <InputLetterForm
                            onSubmitText={handleSubmitLetter}
                            onSubmitPdf={handleSubmitPdf}
                            onSubmitImages={handleSubmitImage}
                            selectedFiles={selectedFiles}
                            onSelectedFilesChange={setSelectedFiles}
                            isLoading={false}
                            initialValue={letterText}
                        />
                    )}

                    {/* Done State */}
                    {requestState.status === "done" && (
                        <LetterResultComponent
                            result={requestState.result}
                            originalLetterText={letterText}
                            originalFiles={originalFiles}
                            originalFileType={originalFileType}
                            sourceLayout={sourceLayout}
                            onStartAgain={handleStartAgain}
                            onUpdateField={handleUpdateField}
                        />
                    )}
                </PixelEnvelope>
            </main>

            <footer className="px-6 py-5 text-center text-xs text-zinc-600">
                Brief Analyzer &copy; 2026 — Extract, verify, and act on your correspondence with confidence.
            </footer>
        </div>
    );
}
