import { letterFieldSchema, type LetterResult } from "./schema";
import { LOW_WORD_CONFIDENCE, type OcrWord } from "./ocr";

function tokenize(text: string): string[] {
    return text
        .normalize("NFC")
        .toLocaleLowerCase("de")
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);
}

/**
 * Marks fields whose source contains a word the OCR read with low confidence
 * in every occurrence. A word read confidently anywhere is not flagged.
 */
export function applyOcrReview(
    result: LetterResult,
    words: OcrWord[],
    threshold = LOW_WORD_CONFIDENCE,
): LetterResult {
    if (!result.data || words.length === 0) return result;

    const maxConfidence = new Map<string, number>();
    for (const word of words) {
        for (const token of tokenize(word.text)) {
            const previous = maxConfidence.get(token);
            if (previous === undefined || word.confidence > previous) {
                maxConfidence.set(token, word.confidence);
            }
        }
    }

    const reasons = [...result.reasons];
    let changed = false;

    for (const field of letterFieldSchema.options) {
        const value = result.data[field];
        if (value === null || value === undefined || value === "") continue;

        const source = result.sources[field]?.trim();
        if (!source) continue;
        if (reasons.some((reason) => reason.field === field)) continue;

        const unclear: string[] = [];
        for (const token of tokenize(source)) {
            const confidence = maxConfidence.get(token);
            if (
                confidence !== undefined &&
                confidence < threshold &&
                !unclear.includes(token)
            ) {
                unclear.push(token);
            }
        }

        if (unclear.length === 0) continue;

        reasons.push({
            field,
            message: `These words may have been read wrong: "${unclear.join('", "')}". Please compare them with your original file.`
        });
        changed = true;
    }

    if (!changed) return result;
    return { ...result, status: "need_review", reasons };
}
