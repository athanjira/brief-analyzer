import { GROUNDED_FIELDS, type GroundedField, type Sources } from "./schema";

function sourceRegex(source: string): RegExp {
    const words = source
        .normalize("NFC")
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

    const before = "(?<![\\p{L}\\p{N}])";
    const after = "(?![\\p{L}\\p{N}])";

    return new RegExp(before + words.join("\\s+") + after, "iu");
}

export function sourceAppears(letterText: string, source: string): boolean {
    const trimmed = source.trim();
    if (trimmed === "") return false;

    return sourceRegex(trimmed).test(letterText.normalize("NFC"));
}

export function findUnverified(sources: Sources, letterText: string): GroundedField[] {
    return GROUNDED_FIELDS.filter((field) => {
        const source = sources[field]?.trim();
        if (!source) return true;
        return !sourceAppears(letterText, source);
    });
}