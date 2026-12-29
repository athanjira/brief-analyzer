import {
    GROUNDED_FIELDS,
    type GroundedField,
    type Letter,
    type LetterInput,
} from "./schema";

function appearsIn(letter: string, value: string, separator: string): boolean {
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

/**
 * Returns the grounded fields that are not backed by the letter.
 *
 * A field is unverified when it has a value but:
 * - the value is not written in the letter (grounding), or
 * - the source is missing, or
 * - the source is not written in the letter (highlighting).
 */
export function findUnverified(
    raw: LetterInput,
    data: Letter,
    letterText: string,
): GroundedField[] {
    return GROUNDED_FIELDS.filter((field) => {
        const value = data[field];
        if (value === null || value === undefined || value === "") return false;

        const rawValue = raw[field]?.value?.trim();
        const source = raw[field]?.source?.trim();

        // grounding: the value must appear in the letter
        const separator = field === "senderAddress" ? "[\\s,]+" : "\\s+";
        if (rawValue && !appearsIn(letterText, rawValue, separator)) {
            return true;
        }

        // highlighting: the source must appear in the letter
        if (!source || !appearsIn(letterText, source, "\\s+")) {
            return true;
        }

        return false;
    });
}
