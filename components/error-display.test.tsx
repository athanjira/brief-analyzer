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
});
