import { describe, expect, it } from "vitest";
import { findUngrounded } from "./grounding";

const letter = `Stadtwerke Musterstadt
GmbH
Hauptstraße 1
12345 Musterstadt
info@stadtwerke.de.
Betrag: 1.250,50 € bis 11.1.2027, Nr. RE-2027-001`;

const base = {
    sender: "Stadtwerke Musterstadt GmbH",
    senderAddress: null,
    senderPhone: null,
    senderEmail: null,
    letterDate: null,
    deadline: null,
    amount: null,
    referenceNumber: null,
    summary: "not checked",
    actionRequired: "not checked",
};

describe("findUngrounded", () => {
    it("accepts values split over lines or joined with commas", () => {
        expect(
            findUngrounded(
                {
                    ...base,
                    senderAddress: "Hauptstraße 1, 12345 Musterstadt",
                    senderEmail: "info@stadtwerke.de",
                    deadline: "11.1.2027",
                    amount: "1.250,50 €",
                    referenceNumber: "RE-2027-001",
                },
                letter,
            ),
        ).toEqual([]);
    });

    it("rejects parts of longer numbers and invented values", () => {
        expect(
            findUngrounded(
                {
                    ...base,
                    deadline: "1.1.2027",
                    amount: "250,50 €",
                    senderPhone: "0123 456",
                    referenceNumber: "RE-2027-00",
                },
                letter,
            ),
        ).toEqual(["senderPhone", "deadline", "amount", "referenceNumber"]);
    });

    it("ignores case", () => {
        expect(findUngrounded(base, letter.toUpperCase())).toEqual([]);
    });

    it("rejects an address made of commas", () => {
        expect(findUngrounded({ ...base, senderAddress: ", ," }, letter)).toEqual([
            "senderAddress",
        ]);
    });
});