import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PixelLoader from "./pixel-loader";

describe("PixelLoader", () => {
    it("shows the fallback message when no message prop is provided", () => {
        const html = renderToStaticMarkup(<PixelLoader />);
        expect(html).toContain("Loading...");
    });

    it("shows the provided loading message", () => {
        const html = renderToStaticMarkup(<PixelLoader message="Reading page 2 of 3…" />);
        expect(html).toContain("Reading page 2 of 3…");
        expect(html).not.toContain("Loading...");
    });
});
