import { letterFieldSchema, type LetterResult } from "./schema";
import { LOW_WORD_CONFIDENCE, type OcrWord } from "./ocr";

function tokenize(text: string): string[] {
    return text
        .normalize("NFC")
        .toLocaleLowerCase("de")
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);
}

interface PositionedToken {
    token: string;
    confidence: number;
}

function buildTokenStreams(words: OcrWord[]): Map<number, PositionedToken[]> {
    const pages = new Map<number, PositionedToken[]>();

    for (const word of words) {
        const page = word.page ?? 0;
        let stream = pages.get(page);
        if (!stream) {
            stream = [];
            pages.set(page, stream);
        }
        for (const token of tokenize(word.text)) {
            stream.push({ token, confidence: word.confidence });
        }
    }

    return pages;
}

function findSourceMatches(
    streams: Map<number, PositionedToken[]>,
    sourceTokens: string[],
): PositionedToken[][] {
    const matches: PositionedToken[][] = [];
    if (sourceTokens.length === 0) return matches;

    for (const stream of streams.values()) {
        const lastStart = stream.length - sourceTokens.length;
        for (let start = 0; start <= lastStart; start++) {
            let matched = true;
            for (let offset = 0; offset < sourceTokens.length; offset++) {
                if (stream[start + offset].token !== sourceTokens[offset]) {
                    matched = false;
                    break;
                }
            }
            if (matched) {
                matches.push(stream.slice(start, start + sourceTokens.length));
            }
        }
    }

    return matches;
}

/**
 * Marks fields whose source appears in the OCR token stream, but every full
 * occurrence of that source contains a low-confidence word. A confident
 * occurrence of the whole source clears the field; a confident matching word
 * elsewhere does not.
 */
export function applyOcrReview(
    result: LetterResult,
    words: OcrWord[],
    threshold = LOW_WORD_CONFIDENCE,
): LetterResult {
    if (!result.data || words.length === 0) return result;

    const tokenStreams = buildTokenStreams(words);
    const reasons = [...result.reasons];
    let changed = false;

    for (const field of letterFieldSchema.options) {
        const value = result.data[field];
        if (value === null || value === undefined || value === "") continue;

        const source = result.sources[field]?.trim();
        if (!source) continue;
        if (reasons.some((reason) => reason.field === field)) continue;

        const sourceTokens = tokenize(source);
        const matches = findSourceMatches(tokenStreams, sourceTokens);
        if (matches.length === 0) continue;

        const hasCrispMatch = matches.some((match) =>
            match.every((token) => token.confidence >= threshold),
        );
        if (hasCrispMatch) continue;

        const unclear: string[] = [];
        for (const match of matches) {
            for (const token of match) {
                if (token.confidence < threshold && !unclear.includes(token.token)) {
                    unclear.push(token.token);
                }
            }
        }
        if (unclear.length === 0) continue;

        reasons.push({
            field,
            message: `These words may have been read wrong: "${unclear.join('", "')}". Please compare them with your original file.`,
        });
        changed = true;
    }

    if (!changed) return result;
    return { ...result, status: "need_review", reasons };
}
