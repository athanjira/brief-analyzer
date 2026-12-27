import { formatISO, isValid, parse } from "date-fns";
import { de } from "date-fns/locale";

const MONTHS = "Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember";

const DATE_FORMATS: { format: string; shape: RegExp }[] = [
    { format: "yyyy-MM-dd", shape: /^\d{4}-\d{2}-\d{2}$/ },
    { format: "d.M.yyyy", shape: /^\d{1,2}\.\d{1,2}\.\d{4}$/ },
    { format: "d. MMMM yyyy", shape: new RegExp(`^\\d{1,2}\\. (?:${MONTHS}) \\d{4}$`, "i") },
];

export function normalizeLetter(data: unknown) {
    const record: Record<string, unknown> =
        data != null && typeof data === "object" ? (data as Record<string, unknown>) : {};

    return {
        sender: toStringRequired(record.sender),
        senderAddress: toStringOrNull(record.senderAddress),
        senderPhone: toStringOrNull(record.senderPhone),
        senderEmail: toStringOrNull(record.senderEmail),
        letterDate: normalizeDateToISOFormat(record.letterDate),
        deadline: normalizeDateToISOFormat(record.deadline),
        amount: normalizeAmount(record.amount),
        referenceNumber: toStringOrNull(record.referenceNumber),
        summary: toStringRequired(record.summary),
        actionRequired: toStringOrNull(record.actionRequired),
    };
}

function toStringRequired(value: unknown): unknown {
    if (value == null) return "";
    if (typeof value !== "string") return value;
    return value.trim();
}

function toStringOrNull(value: unknown): unknown {
    if (value == null) return null;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
}

function normalizeAmount(value: unknown): unknown {
    if (value == null) return null;
    if (typeof value !== "string") return value;

    const trimmed = value.trim();
    if (trimmed === "") return null;

    const cleaned = trimmed
        .replace(/^(?:(?:€|EUR(?:O)?)\s*)+/i, "")
        .replace(/(?:\s*(?:€|EUR(?:O)?))+$/i, "");

    if (cleaned === "") return value;

    // Dot as decimal separator: "1250.50"
    if (/^\d+\.\d{1,2}$/.test(cleaned)) return Number(cleaned);

    // German: "1250" | "1.250" | "1.250,50" | "1250,5" | "1.250,-"
    if (!/^(\d{1,3}(\.\d{3})+|\d+)(,(\d{1,2}|-{1,2}|–))?$/.test(cleaned)) {
        return value; // unparseable -> passthrough
    }

    return Number(
        cleaned
            .replace(/,[-–]+$/, "") // "1.250,-" -> "1.250"
            .replace(/\./g, "")     // remove thousands dots
            .replace(",", "."),     // decimal comma -> dot
    );
}

function normalizeDateToISOFormat(date: unknown): unknown {
    if (date == null) return null;
    if (typeof date !== "string") return date;
    const trimmed = date.trim();
    if (trimmed === "") return null;

    for (const { format, shape } of DATE_FORMATS) {
        if (!shape.test(trimmed)) continue;
        const parsed = parse(trimmed, format, new Date(), { locale: de });
        if (isValid(parsed)) return formatISO(parsed, { representation: "date" });
    }

    return date;
}
