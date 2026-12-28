import type { LetterInput } from "./schema";

const GROUNDED_FIELDS = [
    "sender",
    "senderAddress",
    "senderPhone",
    "senderEmail",
    "letterDate",
    "deadline",
    "amount",
    "referenceNumber",
] as const;

function appearsIn(letter: string, value: string, separator: string) {
    const words = value
        .normalize("NFC")
        .split(new RegExp(separator))
        .filter(Boolean)
        .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

    if (words.length === 0) return false;

    const before = "(?<![\\p{L}\\p{N}]|\\p{N}[.,])";
    const after = "(?![\\p{L}\\p{N}]|[.,]\\p{N})";

    return new RegExp(before + words.join(separator) + after, "iu").test(
        letter.normalize("NFC"),
    );
}

/** Returns the fields whose value is not written in the letter. */
export function findUngrounded(raw: LetterInput, letterText: string) {
    return GROUNDED_FIELDS.filter((field) => {
        const value = raw[field]?.trim();
        if (!value) return false;

        const separator = field === "senderAddress" ? "[\\s,]+" : "\\s+";
        return !appearsIn(letterText, value, separator);
    });
}