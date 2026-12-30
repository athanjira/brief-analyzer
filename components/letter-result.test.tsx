import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { LetterResult } from "@/lib/schema";
import { LetterResultComponent } from "./letter-result";

const noop = () => {};

function render(result: LetterResult) {
    return renderToStaticMarkup(
        <LetterResultComponent
            result={result}
            originalLetterText=""
            onStartAgain={noop}
            onUpdateField={noop}
        />,
    );
}

describe("LetterResultComponent", () => {
    it("shows the reason when extraction returned no data", () => {
        const result: LetterResult = {
            status: "need_review",
            data: null,
            sources: {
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
            },
            originalValues: {
                sender: null,
                senderAddress: null,
                senderPhone: null,
                senderEmail: null,
                letterDate: null,
                deadline: null,
                amount: null,
                referenceNumber: null,
            },
            reasons: [{ field: null, message: "The model did not return a valid letter." }],
            unverified: [],
        };

        const html = render(result);

        expect(html).toContain("The model did not return a valid letter.");
        expect(html).not.toContain("Review the fields marked below.");
        expect(html).toContain("The letter could not be extracted.");
    });

    it("prompts to review fields when there is data", () => {
        const result: LetterResult = {
            status: "need_review",
            data: {
                sender: null,
                senderAddress: null,
                senderPhone: null,
                senderEmail: null,
                letterDate: null,
                deadline: null,
                amount: 5,
                referenceNumber: null,
                summary: "Bill",
                actionRequired: null,
            },
            sources: {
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
            },
            originalValues: {
                sender: null,
                senderAddress: null,
                senderPhone: null,
                senderEmail: null,
                letterDate: null,
                deadline: null,
                amount: null,
                referenceNumber: null,
            },
            reasons: [{ field: "amount", message: "Invalid amount" }],
            unverified: [],
        };

        const html = render(result);

        expect(html).toContain("Review the fields marked below.");
    });
});
