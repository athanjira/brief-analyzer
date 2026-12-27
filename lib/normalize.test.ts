import { describe, expect, it } from "vitest";
import { normalizeLetter } from "./normalize";

describe("normalizeLetter", () => {
    describe("sender (required string)", () => {
        it("trims surrounding whitespace", () => {
            expect(normalizeLetter({ sender: "  ACME GmbH  " }).sender).toBe("ACME GmbH");
        });

        it("maps missing / undefined to empty string", () => {
            expect(normalizeLetter({}).sender).toBe("");
            expect(normalizeLetter({ sender: undefined }).sender).toBe("");
        });

        it("maps null to empty string", () => {
            expect(normalizeLetter({ sender: null }).sender).toBe("");
        });

        it("maps empty / whitespace-only to empty string", () => {
            expect(normalizeLetter({ sender: "" }).sender).toBe("");
            expect(normalizeLetter({ sender: "   " }).sender).toBe("");
        });

        it("passes through an unexpected type", () => {
            expect(normalizeLetter({ sender: 42 }).sender).toBe(42);
        });
    });

    describe("summary (required string)", () => {
        it("trims surrounding whitespace", () => {
            expect(normalizeLetter({ summary: "  pay by friday  " }).summary).toBe("pay by friday");
        });

        it("maps null / empty / whitespace to empty string", () => {
            expect(normalizeLetter({ summary: null }).summary).toBe("");
            expect(normalizeLetter({ summary: "" }).summary).toBe("");
            expect(normalizeLetter({ summary: "   " }).summary).toBe("");
        });

        it("passes through an unexpected type", () => {
            expect(normalizeLetter({ summary: ["list"] }).summary).toEqual(["list"]);
        });
    });

    describe("nullable string fields", () => {
        const fields = [
            "senderAddress",
            "senderPhone",
            "senderEmail",
            "referenceNumber",
            "actionRequired",
        ] as const;

        for (const field of fields) {
            it(`${field}: trims surrounding whitespace`, () => {
                expect(normalizeLetter({ [field]: "  value  " })[field]).toBe("value");
            });

            it(`${field}: maps null / undefined / empty / whitespace to null`, () => {
                expect(normalizeLetter({ [field]: null })[field]).toBeNull();
                expect(normalizeLetter({ [field]: undefined })[field]).toBeNull();
                expect(normalizeLetter({})[field]).toBeNull();
                expect(normalizeLetter({ [field]: "" })[field]).toBeNull();
                expect(normalizeLetter({ [field]: "   " })[field]).toBeNull();
            });

            it(`${field}: passes through an unexpected type`, () => {
                expect(normalizeLetter({ [field]: 123 })[field]).toBe(123);
                expect(normalizeLetter({ [field]: {} })[field]).toEqual({});
            });
        }
    });

    describe("letterDate / deadline", () => {
        const fields = ["letterDate", "deadline"] as const;

        for (const field of fields) {
            it(`${field}: converts German date formats to ISO`, () => {
                expect(normalizeLetter({ [field]: "31.01.2027" })[field]).toBe("2027-01-31");
                expect(normalizeLetter({ [field]: "3.1.2027" })[field]).toBe("2027-01-03");
                expect(normalizeLetter({ [field]: "31. Januar 2027" })[field]).toBe("2027-01-31");
                expect(normalizeLetter({ [field]: "31. JANUAR 2027" })[field]).toBe("2027-01-31");
                expect(normalizeLetter({ [field]: "2027-01-31" })[field]).toBe("2027-01-31");
            });

            it(`${field}: trims surrounding whitespace`, () => {
                expect(normalizeLetter({ [field]: " 31.01.2027 " })[field]).toBe("2027-01-31");
                expect(normalizeLetter({ [field]: " 3.1.2027 " })[field]).toBe("2027-01-03");
                expect(normalizeLetter({ [field]: " 31. Januar 2027 " })[field]).toBe("2027-01-31");
            });

            it(`${field}: maps null / undefined / empty / whitespace to null`, () => {
                expect(normalizeLetter({ [field]: null })[field]).toBeNull();
                expect(normalizeLetter({ [field]: undefined })[field]).toBeNull();
                expect(normalizeLetter({})[field]).toBeNull();
                expect(normalizeLetter({ [field]: "" })[field]).toBeNull();
                expect(normalizeLetter({ [field]: "   " })[field]).toBeNull();
            });

            it(`${field}: passes through an unexpected type`, () => {
                expect(normalizeLetter({ [field]: 20270131 })[field]).toBe(20270131);
                expect(normalizeLetter({ [field]: {} })[field]).toEqual({});
            });

            it(`${field}: passes through strings whose shape does not match the formats`, () => {
                for (const bad of ["1.1.1", "31.1.202", "27-01-31", "31. J 2027", "31.1.27", "31. Januar 27"]) {
                    expect(normalizeLetter({ [field]: bad })[field]).toBe(bad);
                }
            });

            it(`${field}: passes through an invalid calendar date`, () => {
                expect(normalizeLetter({ [field]: "31. Februar 2027" })[field]).toBe("31. Februar 2027");
                expect(normalizeLetter({ [field]: "not a date" })[field]).toBe("not a date");
            });
        }
    });

    describe("amount", () => {
        it("parses German money strings", () => {
            expect(normalizeLetter({ amount: "1.250,50 €" }).amount).toBe(1250.5);
            expect(normalizeLetter({ amount: "1.250,50 Euro" }).amount).toBe(1250.5);
            expect(normalizeLetter({ amount: "1250,50" }).amount).toBe(1250.5);
            expect(normalizeLetter({ amount: "1250,5" }).amount).toBe(1250.5);
            expect(normalizeLetter({ amount: "1.250,-" }).amount).toBe(1250);
            expect(normalizeLetter({ amount: "1.250,–" }).amount).toBe(1250);
        });

        it("parses plain numbers and dot decimals", () => {
            expect(normalizeLetter({ amount: "1250" }).amount).toBe(1250);
            expect(normalizeLetter({ amount: "1.250" }).amount).toBe(1250);
            expect(normalizeLetter({ amount: "1250.50" }).amount).toBe(1250.5);
            expect(normalizeLetter({ amount: "0,00 €" }).amount).toBe(0);
        });

        it("strips €, EUR, and Euro currency markers", () => {
            expect(normalizeLetter({ amount: "1.250,50 €" }).amount).toBe(1250.5);
            expect(normalizeLetter({ amount: "EUR 1.250,50" }).amount).toBe(1250.5);
            expect(normalizeLetter({ amount: "1.250,50EUR" }).amount).toBe(1250.5);
            expect(normalizeLetter({ amount: "1.250,50 Euro" }).amount).toBe(1250.5);
        });

        it("does not strip unrelated words or other symbols", () => {
            expect(normalizeLetter({ amount: "100 EUR plus 20 EUR" }).amount).toBe("100 EUR plus 20 EUR");
            expect(normalizeLetter({ amount: "unbekannt" }).amount).toBe("unbekannt");
            expect(normalizeLetter({ amount: "$1.250,50" }).amount).toBe("$1.250,50");
        });

        it("removes currency only from the start or end, not the middle", () => {
            expect(normalizeLetter({ amount: "€ 1.250,50 €" }).amount).toBe(1250.5);
            expect(normalizeLetter({ amount: "Euro 1.250,50" }).amount).toBe(1250.5);
            expect(normalizeLetter({ amount: "100 EUR 20 EUR" }).amount).toBe("100 EUR 20 EUR");
            expect(normalizeLetter({ amount: "100 € 20 €" }).amount).toBe("100 € 20 €");
        });

        it("maps null / undefined / empty / whitespace to null", () => {
            expect(normalizeLetter({ amount: null }).amount).toBeNull();
            expect(normalizeLetter({ amount: undefined }).amount).toBeNull();
            expect(normalizeLetter({}).amount).toBeNull();
            expect(normalizeLetter({ amount: "" }).amount).toBeNull();
            expect(normalizeLetter({ amount: "   " }).amount).toBeNull();
        });

        it("passes through an already-number amount (including negative)", () => {
            expect(normalizeLetter({ amount: 1234.5 }).amount).toBe(1234.5);
            expect(normalizeLetter({ amount: -5 }).amount).toBe(-5);
        });

        it("passes through an unexpected non-string type", () => {
            expect(normalizeLetter({ amount: true }).amount).toBe(true);
            expect(normalizeLetter({ amount: {} }).amount).toEqual({});
        });

        it("passes through an unparseable or unexpected value", () => {
            expect(normalizeLetter({ amount: "abc" }).amount).toBe("abc");
            expect(normalizeLetter({ amount: "€" }).amount).toBe("€");
            expect(normalizeLetter({ amount: "12 50" }).amount).toBe("12 50");
            expect(normalizeLetter({ amount: "-1.250,50" }).amount).toBe("-1.250,50");
            expect(normalizeLetter({ amount: "1,250.50" }).amount).toBe("1,250.50");
        });
    });

    it("normalizes a complete letter", () => {
        const result = normalizeLetter({
            sender: "  ACME GmbH  ",
            senderAddress: "Musterstraße 1",
            senderPhone: " ",
            senderEmail: "kontakt@acme.de",
            letterDate: "31. Januar 2027",
            deadline: "3.1.2027",
            amount: "1.250,50 €",
            referenceNumber: "RE-2027-001",
            summary: "  Please pay.  ",
            actionRequired: null,
        });

        expect(result).toEqual({
            sender: "ACME GmbH",
            senderAddress: "Musterstraße 1",
            senderPhone: null,
            senderEmail: "kontakt@acme.de",
            letterDate: "2027-01-31",
            deadline: "2027-01-03",
            amount: 1250.5,
            referenceNumber: "RE-2027-001",
            summary: "Please pay.",
            actionRequired: null,
        });
    });

    describe("non-object data", () => {
        const emptyLetter = {
            sender: "",
            senderAddress: null,
            senderPhone: null,
            senderEmail: null,
            letterDate: null,
            deadline: null,
            amount: null,
            referenceNumber: null,
            summary: "",
            actionRequired: null,
        };

        it("does not throw and returns an empty letter for null / undefined", () => {
            expect(normalizeLetter(null)).toEqual(emptyLetter);
            expect(normalizeLetter(undefined)).toEqual(emptyLetter);
        });

        it("does not throw and returns an empty letter for primitives", () => {
            expect(normalizeLetter("not a letter")).toEqual(emptyLetter);
            expect(normalizeLetter(42)).toEqual(emptyLetter);
            expect(normalizeLetter(true)).toEqual(emptyLetter);
        });

        it("does not throw for an array", () => {
            expect(normalizeLetter([])).toEqual(emptyLetter);
        });
    });
});
