import { describe, expect, it } from "vitest";
import { applyOcrReview } from "./ocr-review";
import {
    GROUNDED_FIELDS,
    letterFieldSchema,
    type LetterResult,
    type LetterField,
    type OriginalValues,
    type Sources,
} from "./schema";

function makeResult(overrides: Partial<LetterResult> = {}): LetterResult {
    const sources = Object.fromEntries(
        letterFieldSchema.options.map((field) => [field, null]),
    ) as Sources;
    sources.sender = "AOK Musterstadt";
    sources.amount = "Betrag: 84,20 €";
    sources.summary = "AOK Musterstadt fordert 84,20 €";

    return {
        status: "success",
        data: {
            sender: "AOK Musterstadt",
            senderAddress: null,
            senderPhone: null,
            senderEmail: null,
            letterDate: null,
            deadline: null,
            amount: 84.2,
            referenceNumber: null,
            summary: "AOK Musterstadt fordert 84,20 €",
            actionRequired: null,
        },
        sources,
        originalValues: Object.fromEntries(
            GROUNDED_FIELDS.map((field) => [field, null]),
        ) as OriginalValues,
        reasons: [],
        unverified: [],
        ...overrides,
    };
}

describe("applyOcrReview", () => {
    it("flags fields whose source contains a low-confidence word", () => {
        const result = applyOcrReview(makeResult(), [
            { text: "AOK", confidence: 40 },
            { text: "Musterstadt", confidence: 90 },
            { text: "Betrag:", confidence: 92 },
            { text: "84,20", confidence: 95 },
            { text: "€", confidence: 90 },
            { text: "fordert", confidence: 88 },
        ]);

        expect(result.status).toBe("need_review");
        const senderReason = result.reasons.find((reason) => reason.field === "sender");
        expect(senderReason?.message).toContain("aok");
        expect(result.reasons.some((reason) => reason.field === "amount")).toBe(false);
    });

    it("matches words case-insensitively and ignores punctuation", () => {
        const result = applyOcrReview(
            makeResult(),
            [
                { text: "aok", confidence: 30 },
                { text: "MUSTERSTADT", confidence: 90 },
            ],
            75,
        );

        expect(result.reasons.some((reason) => reason.field === "sender")).toBe(true);
    });

    it("leaves the result unchanged when confidence is high", () => {
        const base = makeResult();
        const result = applyOcrReview(base, [
            { text: "AOK", confidence: 95 },
            { text: "Musterstadt", confidence: 95 },
            { text: "Betrag", confidence: 95 },
            { text: "84,20", confidence: 95 },
        ]);

        expect(result).toBe(base);
    });

    it("flags a blurry source even when the same token is crisp elsewhere", () => {
        const base = makeResult({
            sources: { ...makeResult().sources, deadline: "Frist bis morgen" },
            data: { ...makeResult().data!, deadline: "2027-01-05" },
        });

        const result = applyOcrReview(base, [
            { text: "Frist", confidence: 40 },
            { text: "bis", confidence: 95 },
            { text: "morgen", confidence: 95 },
            { text: "Frist", confidence: 95 },
            { text: "Techniker", confidence: 95 },
            { text: "Krankenkasse", confidence: 95 },
        ]);

        expect(result.status).toBe("need_review");
        const reason = result.reasons.find((item) => item.field === "deadline");
        expect(reason?.message).toContain("frist");
    });

    it("does not flag a field when a blurry token elsewhere has a crisp occurrence in the source", () => {
        const base = makeResult({
            sources: {
                ...makeResult().sources,
                summary: "AOK Musterstadt fordert die 84,20 €",
            },
            data: {
                ...makeResult().data!,
                summary: "AOK Musterstadt fordert die 84,20 €",
            },
        });

        const result = applyOcrReview(base, [
            { text: "AOK", confidence: 95 },
            { text: "Musterstadt", confidence: 95 },
            { text: "fordert", confidence: 95 },
            { text: "die", confidence: 95 },
            { text: "84,20", confidence: 95 },
            { text: "€", confidence: 95 },
            // Blurry occurrence elsewhere, not part of the matched source.
            { text: "die", confidence: 40 },
        ]);

        expect(result.reasons.some((reason) => reason.field === "summary")).toBe(false);
    });

    it("flags a field when the only matching source is blurry", () => {
        const base = makeResult({
            sources: {
                ...makeResult().sources,
                summary: "AOK Musterstadt fordert die 84,20 €",
            },
            data: {
                ...makeResult().data!,
                summary: "AOK Musterstadt fordert die 84,20 €",
            },
        });

        const result = applyOcrReview(base, [
            { text: "AOK", confidence: 95 },
            { text: "Musterstadt", confidence: 95 },
            { text: "fordert", confidence: 95 },
            { text: "die", confidence: 40 },
            { text: "84,20", confidence: 95 },
            { text: "€", confidence: 95 },
        ]);

        expect(result.status).toBe("need_review");
        expect(result.reasons.some((reason) => reason.field === "summary")).toBe(true);
    });

    it("does not flag two matches when one of them is crisp", () => {
        const base = makeResult({
            sources: {
                ...makeResult().sources,
                summary: "AOK Musterstadt fordert die 84,20 €",
            },
            data: {
                ...makeResult().data!,
                summary: "AOK Musterstadt fordert die 84,20 €",
            },
        });

        const result = applyOcrReview(base, [
            // First match: blurry "die".
            { text: "AOK", confidence: 95 },
            { text: "Musterstadt", confidence: 95 },
            { text: "fordert", confidence: 95 },
            { text: "die", confidence: 35 },
            { text: "84,20", confidence: 95 },
            { text: "€", confidence: 95 },
            // Second match: same source with a crisp "die".
            { text: "AOK", confidence: 95 },
            { text: "Musterstadt", confidence: 95 },
            { text: "fordert", confidence: 95 },
            { text: "die", confidence: 92 },
            { text: "84,20", confidence: 95 },
            { text: "€", confidence: 95 },
        ]);

        expect(result.reasons.some((reason) => reason.field === "summary")).toBe(false);
    });

    it("matches repeated tokens at their actual positions", () => {
        const base = makeResult({
            sources: {
                ...makeResult().sources,
                deadline: "die Frist",
                summary: "die Techniker Krankenkasse",
            },
            data: {
                ...makeResult().data!,
                deadline: "2027-01-05",
                summary: "die Techniker Krankenkasse",
            },
        });

        const result = applyOcrReview(base, [
            { text: "die", confidence: 40 },
            { text: "Frist", confidence: 95 },
            { text: "die", confidence: 95 },
            { text: "Techniker", confidence: 95 },
            { text: "Krankenkasse", confidence: 95 },
        ]);

        expect(result.reasons.some((reason) => reason.field === "deadline")).toBe(true);
        expect(result.reasons.some((reason) => reason.field === "summary")).toBe(false);
    });

    it("does not add a duplicate reason for a field already needing review", () => {
        const base = makeResult({
            status: "need_review",
            reasons: [{ field: "sender" as LetterField, message: "No sender found" }],
        });

        const result = applyOcrReview(base, [{ text: "AOK", confidence: 20 }]);

        const senderReasons = result.reasons.filter((reason) => reason.field === "sender");
        expect(senderReasons).toHaveLength(1);
        expect(senderReasons[0].message).toBe("No sender found");
    });
});
