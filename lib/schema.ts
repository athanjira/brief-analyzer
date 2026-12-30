import { z } from "zod";

export const letterSchema = z.object({
    sender: z.string().trim().min(1, "No sender found in the letter").nullable(),
    senderAddress: z.string().trim().min(1).nullable(),
    senderPhone: z.string().trim().min(1).nullable(),
    senderEmail: z.string().trim().pipe(z.email()).nullable(),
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

export const groundedFieldSchema = letterFieldSchema.exclude(["summary", "actionRequired"]);

export type GroundedField = z.infer<typeof groundedFieldSchema>;

export const GROUNDED_FIELDS = groundedFieldSchema.options;

export const reviewReasonSchema = z.object({
    field: letterFieldSchema.nullable(),
    message: z.string().trim().min(1),
});

export type ReviewReason = z.infer<typeof reviewReasonSchema>;

export const originalValuesSchema = z.record(groundedFieldSchema, z.string().nullable());

export type OriginalValues = z.infer<typeof originalValuesSchema>;

export const sourceSchema = z.string().trim().nullable();

export const sourcesSchema = z.record(letterFieldSchema, sourceSchema);

export type Sources = z.infer<typeof sourcesSchema>;

function objectOfFields<T extends z.ZodType>(schema: T) {
    const entries = letterFieldSchema.options.map((field) => [field, schema]);
    return z.object(Object.fromEntries(entries) as Record<LetterField, T>);
}

const sourced = <T extends z.ZodType>(value: T) =>
    z.object({ value, source: sourceSchema });

const requiredRaw = sourced(z.string().trim().min(1));
const optionalRaw = sourced(z.string().trim().nullable());

export const rawLetterSchema = objectOfFields(optionalRaw).extend({
    summary: requiredRaw,
});

export type LetterInput = z.infer<typeof rawLetterSchema>;

export const letterResultSchema = z.object({
    status: z.enum(["success", "need_review"]),
    data: letterSchema.nullable(),
    sources: sourcesSchema,
    originalValues: originalValuesSchema,
    reasons: z.array(reviewReasonSchema),
    // Fields whose source is missing or not found in the letter.
    unverified: z.array(letterFieldSchema),
});

export type LetterResult = z.infer<typeof letterResultSchema>;