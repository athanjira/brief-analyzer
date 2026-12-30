import type { LetterResult } from "./schema";

export const MOCK_TRIGGER = "[MOCK]";

/** Dev-only: triggers the mock when the pasted letter contains the marker. */
export function isMockRequest(text: string): boolean {
    return text.includes(MOCK_TRIGGER);
}

/**
 * A hardcoded result for manually testing the results page UI without
 * calling the Gemini API.
 *
 * It exercises all three card states at once:
 * - verified fields with a source (highlightable in the Original Letter),
 * - an unverified field ("Check manually") — senderPhone has a value but no source,
 * - a "needs review" field (amber, editable) — deadline has an invalid value.
 */
export function mockLetterResult(): LetterResult {
    return {
        status: "need_review",
        data: {
            sender: "Stadtwerke Musterstadt GmbH",
            senderAddress: "Hauptstraße 1, 12345 Musterstadt",
            senderPhone: "0123 456789",
            senderEmail: "info@stadtwerke.de",
            letterDate: "2026-12-03",
            deadline: null,
            amount: 84.2,
            referenceNumber: "RE-2026-00123",
            summary: "Invoice from Stadtwerke Musterstadt for €84.20.",
            actionRequired: "Transfer €84.20 to the stated account by 17 December 2026.",
        },
        sources: {
            sender: "Stadtwerke Musterstadt GmbH",
            senderAddress: "Hauptstraße 1\n12345 Musterstadt",
            senderPhone: null,
            senderEmail: "info@stadtwerke.de",
            letterDate: "3. Dezember 2026",
            deadline: null,
            amount: "84,20 €",
            referenceNumber: "RE-2026-00123",
            summary: null,
            actionRequired: null,
        },
        originalValues: {
            sender: "Stadtwerke Musterstadt GmbH",
            senderAddress: "Hauptstraße 1\n12345 Musterstadt",
            senderPhone: "0123 456789",
            senderEmail: "info@stadtwerke.de",
            letterDate: "3. Dezember 2026",
            deadline: "bald",
            amount: "84,20 €",
            referenceNumber: "RE-2026-00123",
        },
        reasons: [{ field: "deadline", message: 'Invalid ISO date (got "bald")' }],
        unverified: ["senderPhone"],
    };
}
