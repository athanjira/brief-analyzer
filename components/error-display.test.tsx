import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ErrorDisplay } from "./error-display";

describe("ErrorDisplay", () => {
    it("does not blame the user's connection for a 503", () => {
        const html = renderToStaticMarkup(
            <ErrorDisplay
                error={{
                    status: 503,
                    code: "SERVICE_UNAVAILABLE",
                    message: "The extraction service is temporarily unavailable. Please try again later.",
                }}
            />,
        );

        expect(html).toContain("Service Unavailable");
        expect(html).toContain(
            "The extraction service is temporarily unavailable. Please try again later.",
        );
        expect(html.toLowerCase()).not.toContain("connection");
    });

    it("labels OCR error codes without a status as photo errors", () => {
        const html = renderToStaticMarkup(
            <ErrorDisplay error={{ code: "NO_TEXT_FOUND", message: "No text was found in this photo." }} />,
        );

        expect(html).toContain("Couldn&#x27;t Read Photo");
        expect(html).toContain("No text was found in this photo.");
    });

    it("labels the generic OCR fallback as a photo error", () => {
        const html = renderToStaticMarkup(
            <ErrorDisplay error={{ code: "OCR_ERROR", message: "Could not read this photo" }} />,
        );

        expect(html).toContain("Couldn&#x27;t Read Photo");
    });

    it("labels input errors from a PDF as PDF errors", () => {
        const html = renderToStaticMarkup(
            <ErrorDisplay
                error={{ code: "NO_TEXT_FOUND", message: "No text was found in this PDF.", source: "pdf" }}
            />,
        );

        expect(html).toContain("Couldn&#x27;t Read PDF");
    });

    it("uses the custom retry label when provided", () => {
        const html = renderToStaticMarkup(
            <ErrorDisplay
                error={{ code: "NO_TEXT_FOUND", message: "This PDF looks like a scan." }}
                onRetry={() => undefined}
                retryLabel="Try another file"
            />,
        );

        expect(html).toContain("Try another file");
        expect(html).not.toContain("Try Again");
    });
});
