import { normalizeLetter } from "./normalize";
import { letterSchema, type Letter, type LetterField } from "./schema";

type FieldValue = Letter[LetterField];

const MESSAGES: Record<LetterField, string> = {
    sender: "Please enter the sender's name, for example Stadtwerke Musterstadt GmbH.",
    senderAddress: "Please enter a valid address, for example Hauptstraße 1, 12345 Musterstadt.",
    senderPhone: "Please enter a valid phone number, for example 0123 456789.",
    senderEmail: "Please enter a valid email address, for example info@stadtwerke.de.",
    letterDate: "Please enter a valid date, for example 31.12.2026.",
    deadline: "Please enter a valid date, for example 31.12.2026.",
    amount: "Please enter an amount of 0 or more, for example 84,20.",
    referenceNumber: "Please enter a valid reference number, for example RE-2026-00123.",
    summary: "Please enter a summary.",
    actionRequired: "Please enter the required action.",
};

export type FieldValidationResult =
    | { ok: true; value: FieldValue }
    | { ok: false; message: string };

/** Normalizes user input and validates it against the field's schema rule. */
export function validateField(field: LetterField, draft: string): FieldValidationResult {
    const trimmed = draft.trim();
    const normalized = normalizeLetter({ [field]: trimmed === "" ? null : trimmed })[field];
    const parsed = letterSchema.shape[field].safeParse(normalized);

    if (!parsed.success) {
        return { ok: false, message: MESSAGES[field] };
    }

    return { ok: true, value: parsed.data as FieldValue };
}
