import { describe, expect, it } from "vitest";
import { findUnverified } from "./grounding";
import type { Letter, LetterInput } from "./schema";

const letter = `Stadtwerke Musterstadt
GmbH
Hauptstraße 1
12345 Musterstadt
info@example.com.
Betrag: 1.250,50 € bis 11.1.2027, Nr. RE-2027-001`;

const rawBase: LetterInput = {
    sender: { value: "", source: "" },
    senderAddress: { value: "", source: "" },
    senderPhone: { value: "", source: "" },
    senderEmail: { value: "", source: "" },
    letterDate: { value: "", source: "" },
    deadline: { value: "", source: "" },
    amount: { value: "", source: "" },
    referenceNumber: { value: "", source: "" },
    summary: { value: "not checked", source: null },
    actionRequired: { value: null, source: null },
};

const dataBase: Letter = {
    sender: "",
    senderAddress: null,
    senderPhone: null,
    senderEmail: null,
    letterDate: null,
    deadline: null,
    amount: null,
    referenceNumber: null,
    summary: "not checked",
    actionRequired: null,
};

describe("findUnverified", () => {
    it("accepts values and sources that are written in the letter", () => {
        const raw: LetterInput = {
            ...rawBase,
            sender: { value: "Stadtwerke Musterstadt GmbH", source: "Stadtwerke Musterstadt GmbH" },
            senderAddress: {
                value: "Hauptstraße 1, 12345 Musterstadt",
                source: "Hauptstraße 1\n12345 Musterstadt",
            },
            senderEmail: { value: "info@example.com", source: "info@example.com" },
            deadline: { value: "11.1.2027", source: "11.1.2027" },
            amount: { value: "1.250,50 €", source: "1.250,50 €" },
            referenceNumber: { value: "RE-2027-001", source: "RE-2027-001" },
        };
        const data: Letter = {
            ...dataBase,
            sender: "Stadtwerke Musterstadt GmbH",
            senderAddress: "Hauptstraße 1, 12345 Musterstadt",
            senderEmail: "info@example.com",
            deadline: "2027-01-11",
            amount: 1250.5,
            referenceNumber: "RE-2027-001",
        };

        expect(findUnverified(raw, data, letter)).toEqual([]);
    });

    it("flags a value that is not in the letter, even when the source is", () => {
        // regression: the model hallucinated 999,00 € but copied a valid source
        const raw: LetterInput = {
            ...rawBase,
            amount: { value: "999,00 €", source: "1.250,50 €" },
        };
        const data: Letter = { ...dataBase, amount: 999 };

        expect(findUnverified(raw, data, letter)).toContain("amount");
    });

    it("flags a field whose source is missing", () => {
        const raw: LetterInput = {
            ...rawBase,
            amount: { value: "1.250,50 €", source: "" },
        };
        const data: Letter = { ...dataBase, amount: 1250.5 };

        expect(findUnverified(raw, data, letter)).toContain("amount");
    });

    it("flags a source that is not written in the letter", () => {
        const raw: LetterInput = {
            ...rawBase,
            amount: { value: "1.250,50 €", source: "2.000,00 €" },
        };
        const data: Letter = { ...dataBase, amount: 1250.5 };

        expect(findUnverified(raw, data, letter)).toContain("amount");
    });

    it("flags a value that is only part of a longer token", () => {
        const raw: LetterInput = {
            ...rawBase,
            deadline: { value: "1.1.2027", source: "11.1.2027" },
            referenceNumber: { value: "RE-2027-00", source: "RE-2027-001" },
        };
        const data: Letter = {
            ...dataBase,
            deadline: "2027-01-01",
            referenceNumber: "RE-2027-00",
        };

        const result = findUnverified(raw, data, letter);
        expect(result).toContain("deadline");
        expect(result).toContain("referenceNumber");
    });

    it("flags an amount that is only part of a larger amount", () => {
        const raw: LetterInput = {
            ...rawBase,
            amount: { value: "250,50 €", source: "1.250,50 €" },
        };
        const data: Letter = { ...dataBase, amount: 250.5 };

        expect(findUnverified(raw, data, letter)).toContain("amount");
    });

    it("flags a value that appears in the letter but not in its source", () => {
        const feeLetter = "A GmbH\nMahngebühr 5,00 €, gesamt 84,20 €.";
        const raw: LetterInput = {
            ...rawBase,
            amount: { value: "5,00 €", source: "84,20 €" },
        };
        const data: Letter = { ...dataBase, amount: 5 };

        expect(findUnverified(raw, data, feeLetter)).toEqual(["amount"]);
    });

    it("accepts a longer source phrase that contains the value", () => {
        const raw: LetterInput = {
            ...rawBase,
            amount: { value: "1.250,50 €", source: "Betrag: 1.250,50 €" },
        };
        const data: Letter = { ...dataBase, amount: 1250.5 };

        expect(findUnverified(raw, data, letter)).toEqual([]);
    });

    it("does not match a value inside a larger amount in the source", () => {
        const partialLetter = `${letter}\nTeilbetrag 250,50 €`;
        const raw: LetterInput = {
            ...rawBase,
            amount: { value: "250,50 €", source: "1.250,50 €" },
        };
        const data: Letter = { ...dataBase, amount: 250.5 };

        expect(findUnverified(raw, data, partialLetter)).toContain("amount");
    });

    it("grounds dates by their raw value, not the normalized ISO value", () => {
        const dateLetter = "Zahlbar bis 17.12.2026.";
        const raw: LetterInput = {
            ...rawBase,
            deadline: { value: "17.12.2026", source: "17.12.2026" },
        };
        const data: Letter = { ...dataBase, deadline: "2026-12-17" };

        expect(findUnverified(raw, data, dateLetter)).toEqual([]);
    });

    it("ignores case", () => {
        const raw: LetterInput = {
            ...rawBase,
            sender: { value: "stadtwerke musterstadt gmbh", source: "stadtwerke musterstadt gmbh" },
        };
        const data: Letter = { ...dataBase, sender: "stadtwerke musterstadt gmbh" };

        expect(findUnverified(raw, data, letter.toUpperCase())).toEqual([]);
    });

    it("accepts an address joined with a middle dot in the letter", () => {
        const dottedLetter = "Musterstraße 1 · 00000 Musterstadt\n";
        const raw: LetterInput = {
            ...rawBase,
            senderAddress: {
                value: "Musterstraße 1, 00000 Musterstadt",
                source: "Musterstraße 1 · 00000 Musterstadt",
            },
        };
        const data: Letter = {
            ...dataBase,
            senderAddress: "Musterstraße 1, 00000 Musterstadt",
        };

        expect(findUnverified(raw, data, dottedLetter)).toEqual([]);
    });

    it("flags an address made of commas", () => {
        const raw: LetterInput = {
            ...rawBase,
            senderAddress: { value: ", ,", source: ", ," },
        };
        const data: Letter = { ...dataBase, senderAddress: ", ," };

        expect(findUnverified(raw, data, letter)).toContain("senderAddress");
    });

    it("skips fields with no value", () => {
        expect(findUnverified(rawBase, dataBase, letter)).toEqual([]);
    });
});
