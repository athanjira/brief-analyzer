import { describe, expect, it } from "vitest";
import { redactIbans } from "./redact";

describe("redactIbans", () => {
    describe("valid IBANs", () => {
        it("redacts a continuous German IBAN", () => {
            expect(redactIbans("DE89370400440532013000")).toBe("[IBAN]");
        });

        it("redacts a grouped German IBAN", () => {
            expect(redactIbans("DE89 3704 0044 0532 0130 00")).toBe("[IBAN]");
        });

        it("handles lowercase", () => {
            expect(redactIbans("de89370400440532013000")).toBe("[IBAN]");
            expect(redactIbans("de89 3704 0044 0532 0130 00")).toBe("[IBAN]");
        });

        it("redacts IBANs from other countries", () => {
            expect(redactIbans("GB82WEST12345698765432")).toBe("[IBAN]");
            expect(redactIbans("GB82 WEST 1234 5698 7654 32")).toBe("[IBAN]");
            expect(redactIbans("FR14 2004 1010 0505 0001 3M02 606")).toBe("[IBAN]");
            expect(redactIbans("AT61 1904 3002 3457 3201")).toBe("[IBAN]");
            expect(redactIbans("NL91 ABNA 0417 1643 00")).toBe("[IBAN]");
            expect(redactIbans("CH93 0076 2011 6238 5295 7")).toBe("[IBAN]");
        });

        it("redacts an IBAN in the middle of text and keeps the rest", () => {
            expect(redactIbans("IBAN DE89 3704 0044 0532 0130 00 please pay")).toBe(
                "IBAN [IBAN] please pay",
            );
            expect(redactIbans("Pay to DE89 3704 0044 0532 0130 00 before Friday")).toBe(
                "Pay to [IBAN] before Friday",
            );
        });

        it("redacts an IBAN with surrounding punctuation", () => {
            expect(redactIbans("My IBAN is DE89370400440532013000. Thanks")).toBe(
                "My IBAN is [IBAN]. Thanks",
            );
            expect(redactIbans("IBAN: DE89 3704 0044 0532 0130 00, thanks")).toBe(
                "IBAN: [IBAN], thanks",
            );
        });

        it("redacts an IBAN at the start or end of the text", () => {
            expect(redactIbans("DE89 3704 0044 0532 0130 00 is mine")).toBe("[IBAN] is mine");
            expect(redactIbans("ends with DE89 3704 0044 0532 0130 00")).toBe(
                "ends with [IBAN]",
            );
        });

        it("redacts multiple IBANs", () => {
            expect(redactIbans("DE89370400440532013000 DE89370400440532013000")).toBe(
                "[IBAN] [IBAN]",
            );
            expect(redactIbans("two: DE89370400440532013000 and GB82WEST12345698765432")).toBe(
                "two: [IBAN] and [IBAN]",
            );
        });

        it("handles multiple spaces or tabs between groups", () => {
            expect(redactIbans("DE89  3704 0044 0532 0130 00")).toBe("[IBAN]");
            expect(redactIbans("DE89\t3704\t0044\t0532\t0130\t00")).toBe("[IBAN]");
        });

        it("works across newlines", () => {
            expect(redactIbans("line1\nDE89 3704 0044 0532 0130 00\nline2")).toBe(
                "line1\n[IBAN]\nline2",
            );
        });

        it("handles a line break inside a grouped IBAN", () => {
            expect(redactIbans("DE89 3704 0044\n0532 0130 00")).toBe("[IBAN]");
            expect(redactIbans("text\nDE89 3704 0044\n0532 0130 00\nmore")).toBe(
                "text\n[IBAN]\nmore",
            );
        });

        it("does not swallow a value that follows the IBAN", () => {
            expect(redactIbans("DE89 3704 0044 0532 0130 00 65")).toBe("[IBAN] 65");
        });
    });

    describe("invalid or non-IBAN input", () => {
        it("leaves text without an IBAN unchanged", () => {
            expect(redactIbans("not an iban here")).toBe("not an iban here");
            expect(redactIbans("")).toBe("");
        });

        it("does not redact a value that fails the checksum", () => {
            expect(redactIbans("DE89370400440532013001")).toBe("DE89370400440532013001");
        });

        it("does not redact an IBAN-shaped string with an invalid checksum", () => {
            expect(redactIbans("AB12 3456 7890 1234 5678 90")).toBe("AB12 3456 7890 1234 5678 90");
        });

        it("does not hide a reference number that happens to pass the checksum", () => {
            expect(redactIbans("RE26 2027 1026 55 66 77")).toBe("RE26 2027 1026 55 66 77");
        });

        it("leaves an unknown country code alone", () => {
            expect(redactIbans("ZZ12 3456 7890 1234 5678 90")).toBe("ZZ12 3456 7890 1234 5678 90");
        });

        it("does not redact a too-short candidate", () => {
            expect(redactIbans("DE89 3704 0044")).toBe("DE89 3704 0044");
        });

        it("does not redact a candidate glued to a preceding letter", () => {
            expect(redactIbans("xDE89370400440532013000")).toBe("xDE89370400440532013000");
        });

        it("does not redact a candidate glued to a following word", () => {
            expect(redactIbans("DE89370400440532013000account")).toBe(
                "DE89370400440532013000account",
            );
        });
    });
});
