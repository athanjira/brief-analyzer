import { describe, expect, it } from "vitest";
import { buildPageLayout, findSourceMarkers } from "./layout";

describe("layout source markers", () => {
    const page = buildPageLayout("Beispiel GmbH\nBetrag: 84,50 EUR", [
        { text: "Beispiel", rect: { x: 0.1, y: 0.1, width: 0.2, height: 0.05 } },
        { text: "GmbH", rect: { x: 0.31, y: 0.1, width: 0.15, height: 0.05 } },
        { text: "Betrag:", rect: { x: 0.1, y: 0.3, width: 0.2, height: 0.05 } },
        { text: "84,50", rect: { x: 0.31, y: 0.3, width: 0.15, height: 0.05 } },
        { text: "EUR", rect: { x: 0.47, y: 0.3, width: 0.1, height: 0.05 } },
    ]);

    it("maps source phrases to a union of matching token rects on one line", () => {
        const markers = findSourceMarkers([page], "Beispiel GmbH");

        expect(markers).toHaveLength(1);
        expect(markers[0].page).toBe(0);
        expect(markers[0].rect.x).toBeCloseTo(0.1);
        expect(markers[0].rect.width).toBeCloseTo(0.36);
    });

    it("handles multiline source strings", () => {
        const markers = findSourceMarkers([page], "Beispiel GmbH Betrag: 84,50 EUR");

        expect(markers.length).toBeGreaterThanOrEqual(1);
        expect(markers.every((marker) => marker.page === 0)).toBe(true);
    });

    it("returns no markers when the source is not in the page text", () => {
        expect(findSourceMarkers([page], "Nicht vorhanden")).toEqual([]);
    });
});
