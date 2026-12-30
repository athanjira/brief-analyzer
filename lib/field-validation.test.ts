import { describe, expect, it } from "vitest";
import { validateField } from "./field-validation";

describe("validateField", () => {
    describe("deadline", () => {
        it("rejects text that is not a date", () => {
            expect(validateField("deadline", "hello")).toEqual({
                ok: false,
                message: "Please enter a valid date, for example 31.12.2026.",
            });
        });

        it("normalizes a German date to ISO", () => {
            expect(validateField("deadline", "31.12.2026")).toEqual({
                ok: true,
                value: "2026-12-31",
            });
        });

        it("accepts an empty value as null", () => {
            expect(validateField("deadline", "")).toEqual({ ok: true, value: null });
        });
    });

    describe("amount", () => {
        it("rejects a negative amount", () => {
            expect(validateField("amount", "-5")).toEqual({
                ok: false,
                message: "Please enter an amount of 0 or more, for example 84,20.",
            });
        });

        it("normalizes a German amount with a comma", () => {
            expect(validateField("amount", "84,20")).toEqual({ ok: true, value: 84.2 });
        });

        it("accepts zero", () => {
            expect(validateField("amount", "0")).toEqual({ ok: true, value: 0 });
        });

        it("rejects non-numeric text", () => {
            expect(validateField("amount", "abc")).toEqual({
                ok: false,
                message: "Please enter an amount of 0 or more, for example 84,20.",
            });
        });
    });

    describe("other fields", () => {
        it("rejects an empty summary without suggesting an example", () => {
            expect(validateField("summary", "")).toEqual({
                ok: false,
                message: "Please enter a summary.",
            });
        });

        it("accepts an empty action required as null", () => {
            expect(validateField("actionRequired", "")).toEqual({ ok: true, value: null });
        });

        it("rejects an invalid email address", () => {
            expect(validateField("senderEmail", "hello")).toEqual({
                ok: false,
                message: "Please enter a valid email address, for example info@example.com.",
            });
        });

        it("accepts and trims a valid email address", () => {
            expect(validateField("senderEmail", "info@example.com")).toEqual({
                ok: true,
                value: "info@example.com",
            });
        });

        it("validates sender and trims it", () => {
            expect(validateField("sender", "  Stadtwerke Musterstadt GmbH  ")).toEqual({
                ok: true,
                value: "Stadtwerke Musterstadt GmbH",
            });
            expect(validateField("sender", "")).toEqual({
                ok: false,
                message: "Please enter the sender's name, for example Stadtwerke Musterstadt GmbH.",
            });
        });
    });
});
