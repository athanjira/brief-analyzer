"use client";

import type { RefObject } from "react";
import { GROUNDED_FIELDS, type LetterField, type Sources } from "@/lib/schema";

interface LetterHighlighterProps {
    letterText: string;
    sources: Sources;
    activeField: LetterField | null;
    activeLabel: string | null;
    boxRef: RefObject<HTMLDivElement | null>;
    onHover: (field: LetterField | null) => void;
    onFocus: (field: LetterField | null) => void;
    onClick: (field: LetterField) => void;
}

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSourceRegex(source: string): RegExp {
    const words = source.split(/\s+/).filter(Boolean).map(escapeRegex);
    const before = "(?<![\\p{L}\\p{N}])";
    const after = "(?![\\p{L}\\p{N}])";
    return new RegExp(before + words.join("\\s+") + after, "giu");
}

interface Match {
    index: number;
    length: number;
    field: LetterField;
}

export function LetterHighlighter({
    letterText,
    sources,
    activeField,
    activeLabel,
    boxRef,
    onHover,
    onFocus,
    onClick,
}: LetterHighlighterProps) {
    const matches: Match[] = [];

    for (const field of GROUNDED_FIELDS) {
        const source = sources[field]?.trim();
        if (!source) continue;

        const regex = buildSourceRegex(source);
        let m: RegExpExecArray | null;
        while ((m = regex.exec(letterText)) !== null) {
            matches.push({ index: m.index, length: m[0].length, field });
            if (m.index === regex.lastIndex) regex.lastIndex++;
        }
    }

    matches.sort((a, b) => a.index - b.index);

    const nodes: React.ReactNode[] = [];
    let lastIndex = 0;
    const seen: Record<string, boolean> = {};

    for (const match of matches) {
        if (match.index < lastIndex) continue;
        if (match.index > lastIndex) {
            nodes.push(
                <span key={`t-${lastIndex}`}>{letterText.slice(lastIndex, match.index)}</span>,
            );
        }

        const text = letterText.slice(match.index, match.index + match.length);
        const isActive = activeField === match.field;
        const isFirst = !seen[match.field];
        seen[match.field] = true;

        const highlightClasses =
            "relative px-0.5 font-semibold text-[#0F1F38] outline-none " +
            (isActive
                ? "bg-[#E8B85C] shadow-[0_0_0_3px_#1F4E8C]"
                : activeField !== null
                    ? "bg-transparent"
                    : "bg-[#FBE7B5]");

        nodes.push(
            <mark
                key={`m-${match.index}`}
                data-field={match.field}
                tabIndex={0}
                onMouseEnter={() => onHover(match.field)}
                onMouseLeave={() => onHover(null)}
                onFocus={() => onFocus(match.field)}
                onBlur={() => onFocus(null)}
                onClick={() => onClick(match.field)}
                className={highlightClasses}
            >
                {isActive && isFirst && activeLabel && (
                    <span className="pointer-events-none absolute bottom-full left-0 mb-1 whitespace-nowrap px-1.5 py-0.5 font-heading text-[10px] uppercase tracking-wide text-white bg-[#1F4E8C]">
                        {activeLabel}
                    </span>
                )}
                {text}
            </mark>,
        );

        lastIndex = match.index + match.length;
    }

    if (lastIndex < letterText.length) {
        nodes.push(<span key="t-end">{letterText.slice(lastIndex)}</span>);
    }

    return (
        <div
            ref={boxRef}
            className="whitespace-pre-wrap font-mono text-xs leading-relaxed rounded-none p-5 max-h-96 overflow-y-auto bg-[#FFFDF7] border-2 border-[#0F1F38] text-[#0F1F38]"
        >
            {nodes}
        </div>
    );
}
