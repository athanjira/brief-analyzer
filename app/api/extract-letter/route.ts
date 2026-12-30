import { apiError } from "@/lib/api-error";
import { extractLetter } from "@/lib/gemini";
import { logRequest } from "@/lib/logger";
import { isMockRequest, mockLetterResult } from "@/lib/mock-result";
import { checkDailyLimit, checkIpLimit } from "@/lib/rate-limit";
import { APICallError, RetryError } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const method = "POST";
const path = "/api/extract-letter";
const MAX_LENGTH = 20_000;
const TIMEOUT_MS = 30_000;

const bodySchema = z.object(
    {
        letterText: z
            .string({ error: "letterText must be a string" })
            .trim()
            .min(1, "The letter is empty")
            .max(MAX_LENGTH, `The letter is longer than ${MAX_LENGTH} characters`),
    },
    { error: "Request body must be a JSON object" },
);

const NETWORK_ERROR_CODES = new Set([
    "ENOTFOUND",
    "EAI_AGAIN",
    "ECONNREFUSED",
    "ECONNRESET",
    "ECONNABORTED",
    "ETIMEDOUT",
    "ENETUNREACH",
    "EHOSTUNREACH",
    "EPIPE",
    "UND_ERR_CONNECT_TIMEOUT",
    "UND_ERR_SOCKET",
    "UND_ERR_CLOSED",
]);

function hasNetworkError(error: unknown): boolean {
    let current: unknown = RetryError.isInstance(error) ? error.lastError : error;
    const seen = new Set<unknown>();

    while (current && typeof current === "object" && !seen.has(current)) {
        seen.add(current);

        if (APICallError.isInstance(current) && current.statusCode === undefined) {
            return true;
        }

        if (current instanceof Error) {
            const message = current.message.toLowerCase();
            if (message.includes("fetch failed") || message.includes("cannot connect to api")) {
                return true;
            }
            const code = (current as { code?: unknown }).code;
            if (typeof code === "string" && NETWORK_ERROR_CODES.has(code)) {
                return true;
            }
        }

        current = (current as { cause?: unknown }).cause;
    }

    return false;
}

function isGeminiRateLimit(error: unknown) {
    const cause = RetryError.isInstance(error) ? error.lastError : error;
    return APICallError.isInstance(cause) && cause.statusCode === 429;
}

export async function POST(request: NextRequest) {
    const start = Date.now();
    const timeout = AbortSignal.timeout(TIMEOUT_MS);

    try {
        const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
        const ipLimit = await checkIpLimit(ip);

        if (!ipLimit.allowed) {
            logRequest({
                method,
                path,
                status: 429,
                durationMs: Date.now() - start,
                errorCode: "RATE_LIMITED",
                errorMessage: "IP limit",
            });
            return apiError(429, "RATE_LIMITED", "Too many requests", undefined, {
                "Retry-After": String(ipLimit.retryAfterSeconds),
            });
        }

        let body: unknown;
        try {
            body = await request.json();
        } catch {
            logRequest({
                method,
                path,
                status: 400,
                durationMs: Date.now() - start,
                errorCode: "BAD_REQUEST",
            });
            return apiError(400, "BAD_REQUEST", "Request body must be valid JSON");
        }

        const parsed = bodySchema.safeParse(body);
        if (!parsed.success) {
            logRequest({
                method,
                path,
                status: 400,
                durationMs: Date.now() - start,
                errorCode: "VALIDATION_ERROR",
            });
            return apiError(400, "VALIDATION_ERROR", parsed.error.issues[0].message);
        }

        // Dev-only: return a hardcoded result for manually testing the UI.
        if (process.env.NODE_ENV !== "production" && isMockRequest(parsed.data.letterText)) {
            logRequest({ method, path, status: 200, durationMs: Date.now() - start });
            return NextResponse.json(mockLetterResult(), { status: 200 });
        }

        const dailyLimit = await checkDailyLimit();

        if (!dailyLimit.allowed) {
            logRequest({
                method,
                path,
                status: 429,
                durationMs: Date.now() - start,
                errorCode: "RATE_LIMITED",
                errorMessage: "Daily limit",
            });
            return apiError(
                429,
                "RATE_LIMITED",
                "The daily limit has been reached, try again tomorrow",
                undefined,
                { "Retry-After": String(dailyLimit.retryAfterSeconds) },
            );
        }

        const result = await extractLetter(
            parsed.data.letterText,
            AbortSignal.any([request.signal, timeout]),
        );
        logRequest({ method, path, status: 200, durationMs: Date.now() - start });
        return NextResponse.json(result, { status: 200 });
    } catch (error) {
        if (request.signal.aborted) {
            logRequest({ method, path, status: 499, durationMs: Date.now() - start });
            return new NextResponse(null, { status: 499 });
        }

        if (timeout.aborted) {
            logRequest({
                method,
                path,
                status: 504,
                durationMs: Date.now() - start,
                errorCode: "SERVICE_UNAVAILABLE",
                errorMessage: "Timeout",
            });
            return apiError(504, "SERVICE_UNAVAILABLE", "The extraction took too long, try again");
        }

        const limited = isGeminiRateLimit(error);
        const offline = !limited && hasNetworkError(error);

        if (offline) {
            logRequest({
                method,
                path,
                status: 503,
                durationMs: Date.now() - start,
                errorCode: "SERVICE_UNAVAILABLE",
                errorMessage: error instanceof Error ? error.message : String(error),
            });
            return apiError(
                503,
                "SERVICE_UNAVAILABLE",
                "Couldn't reach the extraction service. Check your connection and try again.",
            );
        }

        const status = limited ? 429 : 500;
        const code = limited ? "RATE_LIMITED" : "INTERNAL_ERROR";

        logRequest({
            method,
            path,
            status,
            durationMs: Date.now() - start,
            errorCode: code,
            errorMessage: error instanceof Error ? error.message : String(error),
        });
        return apiError(
            status,
            code,
            limited ? "The service is busy, try again later" : "Extraction failed",
        );
    }
}