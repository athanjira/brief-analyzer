"use client";

import { isInputErrorCode } from "@/lib/input-errors";

interface AppError {
    status?: number;
    code: string;
    message: string;
    retryAfter?: string;
    source?: "text" | "pdf" | "image";
}

interface ErrorDisplayProps {
    error: AppError | null;
    onRetry?: () => void;
    retryLabel?: string;
    onDismiss?: () => void;
}

function formatRetryAfter(retryAfter: string): { text: string; exact: boolean } | null {
    const seconds = Number(retryAfter);
    if (!Number.isFinite(seconds) || seconds <= 0) return null;

    if (seconds < 60) {
        const value = Math.ceil(seconds);
        return { text: `${value} ${value === 1 ? "second" : "seconds"}`, exact: true };
    }

    if (seconds < 3600) {
        const value = Math.ceil(seconds / 60);
        return { text: `${value} ${value === 1 ? "minute" : "minutes"}`, exact: false };
    }

    const hours = Math.ceil((seconds / 3600) * 10) / 10;
    return { text: `${hours} ${hours === 1 ? "hour" : "hours"}`, exact: false };
}

export function ErrorDisplay({ error, onRetry, retryLabel = "Try Again", onDismiss }: ErrorDisplayProps) {
    if (!error) return null;

    const { status, code, message, retryAfter, source } = error;

    let title = "Error";
    let description = message;

    if (code === "NETWORK_ERROR") {
        title = "Connection Problem";
        description = message || "Couldn't reach the server. Check your connection and try again.";
    } else if (!status) {
        if (isInputErrorCode(code) || code === "OCR_ERROR") {
            title = source === "pdf" ? "Couldn't Read PDF" : source === "text" ? "Error" : "Couldn't Read Photo";
        } else {
            title = "Error";
        }
        description = message || "Something went wrong. Please try again.";
    } else if (status === 400) {
        title = "Bad Request";
        description = message || "The request could not be understood or is missing required information.";
    } else if (status === 429) {
        title = "Rate Limit Reached";
        const wait = retryAfter ? formatRetryAfter(retryAfter) : null;
        description = wait
            ? `You have reached the rate limit. You can try again ${wait.exact ? "in" : "in about"} ${wait.text}.`
            : message || "Too many requests. Please try again later.";
    } else if (status === 503) {
        title = "Service Unavailable";
        description =
            message || "The extraction service is temporarily unavailable. Please try again later.";
    } else if (status === 504) {
        title = "Request Timed Out";
        description = message || "The request took too long. Please try again.";
    } else if (status >= 500) {
        title = "Internal Server Error";
        description = "There is an error on our side. Please try again later.";
    }

    return (
        <div role="alert" className="px-border px-error w-full bg-[#FDEDEA] p-4 text-[#0F1F38] flex flex-col gap-3">
            <div className="flex items-start justify-between">
                <div>
                    <h3 className="font-bold text-sm flex items-center gap-2 text-[#C8372D]">
                        <span className="inline-block h-2 w-2 bg-[#C8372D]" />
                        {title}
                        {status ? ` (${status})` : ""}
                    </h3>
                    <p className="mt-1 text-sm text-[#0F1F38]">{description}</p>
                </div>
                {onDismiss && (
                    <button
                        onClick={onDismiss}
                        className="text-[#C8372D] hover:text-[#8A211B] text-sm font-bold"
                        aria-label="Dismiss error"
                    >
                        ✕
                    </button>
                )}
            </div>
            {onRetry && (
                <div className="flex justify-end">
                    <button
                        onClick={onRetry}
                        className="px-error-btn mr-2 mb-2 bg-[#C8372D] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#A52A22]"
                    >
                        {retryLabel}
                    </button>
                </div>
            )}
        </div>
    );
}
