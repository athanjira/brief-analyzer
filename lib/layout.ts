export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface LayoutWord {
    text: string;
    rect: Rect;
    confidence?: number;
}

export interface LayoutToken extends LayoutWord {
    start: number;
    end: number;
}

export interface PageLayout {
    text: string;
    tokens: LayoutToken[];
}

export interface SourceMarker {
    page: number;
    rect: Rect;
}

export function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildSourceRegex(source: string): RegExp {
    const words = source
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map(escapeRegex);
    const before = "(?<![\\p{L}\\p{N}])";
    const after = "(?![\\p{L}\\p{N}])";
    return new RegExp(before + words.join("\\s+") + after, "giu");
}

export function buildPageLayout(text: string, words: LayoutWord[]): PageLayout {
    const tokens: LayoutToken[] = [];
    let cursor = 0;

    for (const word of words) {
        const clean = word.text.replace(/\s+/g, " ").trim();
        if (!clean) continue;

        let index = text.indexOf(clean, cursor);
        if (index === -1) {
            index = text.toLowerCase().indexOf(clean.toLowerCase(), cursor);
        }
        if (index === -1) continue;

        tokens.push({
            text: clean,
            rect: word.rect,
            confidence: word.confidence,
            start: index,
            end: index + clean.length,
        });
        cursor = index + clean.length;
    }

    return { text, tokens };
}

function unionRects(rects: Rect[]): Rect {
    const left = Math.min(...rects.map((rect) => rect.x));
    const top = Math.min(...rects.map((rect) => rect.y));
    const right = Math.max(...rects.map((rect) => rect.x + rect.width));
    const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
    return { x: left, y: top, width: right - left, height: bottom - top };
}

function groupRectsByLine(rects: Rect[]): Rect[] {
    const lines: Rect[][] = [];

    for (const rect of rects) {
        const line = lines.find((group) => {
            const bounds = unionRects(group);
            const top = Math.min(bounds.y, rect.y);
            const bottom = Math.max(bounds.y + bounds.height, rect.y + rect.height);
            const overlap = Math.min(bounds.y + bounds.height, rect.y + rect.height) - top;
            return overlap > 0 && overlap >= Math.min(bounds.height, rect.height) * 0.4 && bottom - top < Math.max(bounds.height, rect.height) * 2;
        });
        if (line) line.push(rect);
        else lines.push([rect]);
    }

    return lines.map(unionRects);
}

export function findSourceMarkers(pages: PageLayout[], source: string): SourceMarker[] {
    const trimmed = source.trim();
    if (!trimmed) return [];

    const regex = buildSourceRegex(trimmed);
    const markers: SourceMarker[] = [];

    for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
        const page = pages[pageIndex];
        regex.lastIndex = 0;
        let match: RegExpExecArray | null;

        while ((match = regex.exec(page.text)) !== null) {
            const start = match.index;
            const end = start + match[0].length;
            const rects = page.tokens
                .filter((token) => token.end > start && token.start < end)
                .map((token) => token.rect);

            for (const rect of groupRectsByLine(rects)) {
                markers.push({ page: pageIndex, rect });
            }

            if (match.index === regex.lastIndex) regex.lastIndex++;
        }
    }

    return markers;
}
