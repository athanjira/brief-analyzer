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
 * - the source is missing, or
 * - the source is not written in the letter (highlighting), or
 * - the source does not contain the value (grounding).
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

        const separator = field === "senderAddress" ? "[\\s,;·•|]+" : "\\s+";

        // highlighting: the source must appear in the letter
        if (!source || !appearsIn(letterText, source, "\\s+")) {
            return true;
        }

        // grounding: the source must contain the value it is quoted for
        if (rawValue && !appearsIn(source, rawValue, separator)) {
            return true;
        }

        return false;
    });
}
