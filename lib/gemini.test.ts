import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoObjectGeneratedError, NoOutputGeneratedError } from "ai";
import { extractLetter } from "./gemini";
import { LETTER_EXTRACTION_PROMPT } from "./prompt";
import { rawLetterSchema, type LetterInput } from "./schema";

vi.mock("server-only", () => ({}));

const { generateText, googleModel, createGoogleGenerativeAI } = vi.hoisted(() => {
    const googleModel = vi.fn();
    const createGoogleGenerativeAI = vi.fn(() => googleModel);
    return { generateText: vi.fn(), googleModel, createGoogleGenerativeAI };
});

vi.mock("ai", async (importOriginal) => {
    const actual = await importOriginal<typeof import("ai")>();
    return {
        ...actual,
        generateText,
        Output: { object: (options: unknown) => options },
    };
});

vi.mock("@ai-sdk/google", () => ({ createGoogleGenerativeAI }));

const validRaw: LetterInput = {
    sender: "ACME GmbH",
    senderAddress: "Musterstraße 1",
    senderPhone: null,
    senderEmail: null,
    letterDate: "31. Januar 2027",
    deadline: "3.1.2027",
    amount: "1.250,50 €",
    referenceNumber: "RE-2027-001",
    summary: "Please pay.",
    actionRequired: "Transfer the amount.",
};

const expectedLetter = {
    sender: "ACME GmbH",
    senderAddress: "Musterstraße 1",
    senderPhone: null,
    senderEmail: null,
    letterDate: "2027-01-31",
    deadline: "2027-01-03",
    amount: 1250.5,
    referenceNumber: "RE-2027-001",
    summary: "Please pay.",
    actionRequired: "Transfer the amount.",
};

describe("extractLetter", () => {
    beforeEach(() => {
        generateText.mockReset();
        googleModel.mockReset();
        googleModel.mockReturnValue("mock-model");
        createGoogleGenerativeAI.mockClear();
        vi.stubEnv("GEMINI_API_KEY", "test-key");
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("throws when GEMINI_API_KEY is not set", async () => {
        vi.stubEnv("GEMINI_API_KEY", "");

        await expect(extractLetter("letter text")).rejects.toThrow(
            "GEMINI_API_KEY is not set",
        );
        expect(generateText).not.toHaveBeenCalled();
    });

    it("returns the normalized letter and sends the redacted prompt", async () => {
        generateText.mockResolvedValue({ output: validRaw });

        const result = await extractLetter("Pay to DE89 3704 0044 0532 0130 00.");

        expect(result).toEqual({ status: "success", data: expectedLetter, reasons: null });
        expect(createGoogleGenerativeAI).toHaveBeenCalledWith({ apiKey: "test-key" });
        expect(googleModel).toHaveBeenCalledWith("gemini-3.5-flash-lite");
        expect(generateText).toHaveBeenCalledTimes(1);

        const options = generateText.mock.calls[0][0];
        expect(options.model).toBe("mock-model");
        expect(options.instructions).toBe(LETTER_EXTRACTION_PROMPT);
        expect(options.prompt).toBe("<letter>\nPay to [IBAN].\n</letter>");
        expect((options.output as { schema: unknown }).schema).toBe(rawLetterSchema);
    });

    it("returns need_review with partial data when a nullable field is invalid", async () => {
        generateText.mockResolvedValue({ output: { ...validRaw, deadline: "not a date" } });

        const result = await extractLetter("letter text");

        expect(result.status).toBe("need_review");
        if (result.status !== "need_review") throw new Error("expected need_review");
        expect(result.data).toEqual({ ...expectedLetter, deadline: null });
        expect(result.reasons).toHaveLength(1);
        expect(result.reasons[0]).toMatch(/^deadline:/);
        expect(result.reasons[0]).toContain("not a date");
    });

    it("returns need_review with null data when a required field is invalid", async () => {
        generateText.mockResolvedValue({ output: { ...validRaw, sender: "" } });

        const result = await extractLetter("letter text");

        expect(result.status).toBe("need_review");
        if (result.status !== "need_review") throw new Error("expected need_review");
        expect(result.data).toBeNull();
        expect(result.reasons).toHaveLength(1);
        expect(result.reasons[0]).toMatch(/^sender:/);
    });

    it("returns need_review when the model produces no valid output", async () => {
        generateText.mockRejectedValue(new NoOutputGeneratedError({}));

        const result = await extractLetter("letter text");

        expect(result).toEqual({
            status: "need_review",
            data: null,
            reasons: ["The model did not return a valid letter"],
        });
    });

    it("returns need_review when the model produces no object", async () => {
        generateText.mockRejectedValue(
            new NoObjectGeneratedError({
                message: "no object",
                text: "",
                response: {
                    id: "response-id",
                    modelId: "gemini-3.5-flash-lite",
                    timestamp: new Date(),
                    headers: {},
                },
                usage: {
                    inputTokens: 0,
                    inputTokenDetails: { noCacheTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
                    outputTokens: 0,
                    outputTokenDetails: { textTokens: 0, reasoningTokens: 0 },
                    totalTokens: 0,
                },
                finishReason: "stop",
            }),
        );

        const result = await extractLetter("letter text");

        expect(result).toEqual({
            status: "need_review",
            data: null,
            reasons: ["The model did not return a valid letter"],
        });
    });

    it("rethrows unexpected errors", async () => {
        const error = new Error("rate limited");
        generateText.mockRejectedValue(error);

        await expect(extractLetter("letter text")).rejects.toBe(error);
    });
});
