import { z } from "zod";

export const letterSchema = z.object({
    sender: z.string().trim().min(1),
    senderAddress: z.string().trim().min(1).nullable(),
    senderPhone: z.string().trim().min(1).nullable(),
    senderEmail: z.string().trim().min(1).nullable(),
    letterDate: z.iso.date().nullable(), // YYYY-MM-DD
    deadline: z.iso.date().nullable(), // YYYY-MM-DD
    amount: z.number().nonnegative().nullable(),
    referenceNumber: z.string().trim().min(1).nullable(),
    summary: z.string().trim().min(1),
    actionRequired: z.string().trim().min(1).nullable().describe("null means no action is required"),
});

export type Letter = z.infer<typeof letterSchema>;

export const letterFieldSchema = letterSchema.keyof();

export type LetterField = z.infer<typeof letterFieldSchema>;

export const reviewReasonSchema = z.object({
    field: letterFieldSchema.nullable(),
    message: z.string().trim().min(1),
});

export type ReviewReason = z.infer<typeof reviewReasonSchema>;

export const originalValuesSchema = z.object({
    sender: z.string().nullable(),
    senderAddress: z.string().nullable(),
    senderPhone: z.string().nullable(),
    senderEmail: z.string().nullable(),
    letterDate: z.string().nullable(),
    deadline: z.string().nullable(),
    amount: z.string().nullable(),
    referenceNumber: z.string().nullable(),
});

export type OriginalValues = z.infer<typeof originalValuesSchema>;

export const rawLetterSchema = letterSchema.extend({
    letterDate: z.string().trim().nullable(),
    deadline: z.string().trim().nullable(),
    amount: z.string().trim().nullable(),
});

export type LetterInput = z.infer<typeof rawLetterSchema>;

export const letterResultSchema = z.discriminatedUnion("status", [
    z.object({
        data: letterSchema,
        originalValues: originalValuesSchema,
        status: z.literal("success"),
        reasons: z.array(reviewReasonSchema).length(0),
    }),
    z.object({
        data: letterSchema.nullable(),
        originalValues: originalValuesSchema,
        status: z.literal("need_review"),
        reasons: z.array(reviewReasonSchema).min(1),
    }),
]);

export type LetterResult = z.infer<typeof letterResultSchema>;