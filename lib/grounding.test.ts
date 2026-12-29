import { describe, expect, it } from "vitest";
import { findUnverified } from "./grounding";
import type { Sources } from "./schema";

const letter = `Stadtwerke Musterstadt
GmbH
Hauptstraße 1
12345 Musterstadt
info@stadtwerke.de.
Betrag: 1.250,50 € bis 11.1.2027, Nr. RE-2027-001`;

const base: Sources = {
    sender: null,
    senderAddress: null,
    senderPhone: null,
    senderEmail: null,
    letterDate: null,
    deadline: null,
    amount: null,
    referenceNumber: null,
    summary: null,
    actionRequired: null,
};

describe("findUnverified", () => {
    it("does not flag a source that appears in the letter", () => {
        const result = findUnverified(
            { ...base, sender: "Stadtwerke Musterstadt GmbH" },
            letter,
        );
        expect(result).not.toContain("sender");
    });

    it("flags a field whose source is missing", () => {
        const result = findUnverified({ ...base, deadline: "11.1.2027" }, letter);
        expect(result).toContain("sender");
    });

    it("flags a source that is not written in the letter", () => {
        const result = findUnverified({ ...base, amount: "999,99 €" }, letter);
        expect(result).toContain("amount");
    });

    it("flags a source that is only part of a longer token", () => {
        const result = findUnverified({ ...base, referenceNumber: "RE-2027-00" }, letter);
        expect(result).toContain("referenceNumber");
    });

    it("ignores case", () => {
        const result = findUnverified(
            { ...base, sender: "stadtwerke musterstadt gmbh" },
            letter.toUpperCase(),
        );
        expect(result).not.toContain("sender");
    });

    it("matches a source split across lines", () => {
        const result = findUnverified(
            { ...base, sender: "Stadtwerke Musterstadt GmbH" },
            letter,
        );
        expect(result).not.toContain("sender");
    });
});
