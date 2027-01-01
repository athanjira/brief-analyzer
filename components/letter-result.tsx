"use client";

import { format, isValid, parseISO } from "date-fns";
import { useEffect, useMemo, useRef, useState } from "react";
import { validateField } from "@/lib/field-validation";
import {
    buildSourceRegex,
    findSourceMarkers,
    type PageLayout,
    type SourceMarker,
} from "@/lib/layout";
import { loadPdfjs } from "@/lib/pdf";
import { GROUNDED_FIELDS, type LetterResult, type LetterField, type Letter, type Sources } from "@/lib/schema";
import { LetterHighlighter } from "./letter-highlighter";

interface LetterResultProps {
    result: LetterResult;
    originalLetterText: string;
    originalFiles?: File[];
    originalFileType?: "pdf" | "image";
    sourceLayout?: PageLayout[] | null;
    onStartAgain: () => void;
    onUpdateField: (field: keyof Letter, value: string | number | null) => void;
}

const FIELD_LABELS: Record<LetterField, string> = {
    sender: "Sender",
    senderAddress: "Sender Address",
    senderPhone: "Sender Phone",
    senderEmail: "Sender Email",
    letterDate: "Letter Date",
    deadline: "Deadline",
    amount: "Amount",
    referenceNumber: "Reference Number",
    summary: "Summary",
    actionRequired: "Action Required",
};

const EMPTY_LETTER: Letter = {
    sender: null,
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

const EMPTY_SOURCES: Sources = {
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
};

const KEY_FIELDS: Array<keyof Letter> = ["summary", "actionRequired"];
const DETAIL_FIELDS: Array<keyof Letter> = [
    "sender",
    "senderAddress",
    "senderPhone",
    "senderEmail",
    "letterDate",
    "deadline",
    "amount",
    "referenceNumber",
];

type Selection = { field: LetterField; via: "card" | "highlight" };

function formatValue(field: LetterField, value: Letter[LetterField]): string {
    if (value === null || value === undefined || value === "") return "-";
    if (field === "amount" && typeof value === "number") {
        return `€${value.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        })}`;
    }
    if ((field === "letterDate" || field === "deadline") && typeof value === "string") {
        const parsed = parseISO(value);
        return isValid(parsed) ? format(parsed, "d MMMM yyyy") : value;
    }
    return String(value);
}

function toDraftValue(value: Letter[LetterField]): string {
    if (value === null || value === undefined) return "";
    return String(value);
}

interface EditableFieldProps {
    field: LetterField;
    initialValue: string;
    isLongText: boolean;
    onVerify: (field: LetterField, value: string | number | null) => void;
}

function EditableField({ field, initialValue, isLongText, onVerify }: EditableFieldProps) {
    const [draft, setDraft] = useState(initialValue);
    const [error, setError] = useState<string | null>(null);

    const handleDraftChange = (value: string) => {
        setDraft(value);
        setError(null);
    };

    const handleVerify = () => {
        const result = validateField(field, draft);
        if (!result.ok) {
            setError(result.message);
            return;
        }
        setError(null);
        onVerify(field, result.value);
    };

    return (
        <div className="flex flex-col gap-5">
            {isLongText ? (
                <textarea
                    value={draft}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    rows={field === "summary" ? 4 : 3}
                    className="px-border w-full bg-[#FFFDF7] p-4 text-sm text-[#0F1F38]"
                />
            ) : (
                <input
                    type="text"
                    inputMode={field === "amount" ? "decimal" : undefined}
                    value={draft}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    className="px-border w-full bg-[#FFFDF7] p-4 text-sm text-[#0F1F38]"
                />
            )}
            {error && (
                <p role="alert" className="text-xs font-semibold text-[#C8372D]">
                    {error}
                </p>
            )}
            <div className="flex justify-end">
                <button
                    type="button"
                    onClick={handleVerify}
                    className="px-shadow bg-[#FFFDF7] px-3 py-1.5 text-xs font-semibold text-[#0F1F38] transition-colors hover:bg-[#DCE5EE]"
                >
                    Verify
                </button>
            </div>
        </div>
    );
}

interface MarkerOverlayProps {
    pageIndex: number;
    markersByField: Partial<Record<LetterField, SourceMarker[]>>;
    activeField: LetterField | null;
    onHover: (field: LetterField | null) => void;
    onFocus: (field: LetterField | null) => void;
    onClick: (field: LetterField) => void;
}

function MarkerOverlay({
    pageIndex,
    markersByField,
    activeField,
    onHover,
    onFocus,
    onClick,
}: MarkerOverlayProps) {
    const labelledFields = new Set<LetterField>();

    return (
        <div className="pointer-events-none absolute inset-0">
            {GROUNDED_FIELDS.map((field) =>
                (markersByField[field] ?? []).map((marker, index) => {
                    if (marker.page !== pageIndex) return null;
                    const isActive = activeField === field;
                    const showLabel = isActive && !labelledFields.has(field);
                    if (isActive) labelledFields.add(field);

                    return (
                        <button
                            key={`${field}-${marker.page}-${index}`}
                            type="button"
                            data-field={field}
                            tabIndex={0}
                            aria-label={`Highlight ${FIELD_LABELS[field]}`}
                            onMouseEnter={() => onHover(field)}
                            onMouseLeave={() => onHover(null)}
                            onFocus={() => onFocus(field)}
                            onBlur={() => onFocus(null)}
                            onClick={() => onClick(field)}
                            style={{
                                left: `${marker.rect.x * 100}%`,
                                top: `${marker.rect.y * 100}%`,
                                width: `${marker.rect.width * 100}%`,
                                height: `${marker.rect.height * 100}%`,
                            }}
                            className={
                                "pointer-events-auto absolute cursor-pointer border-0 p-0 outline-none " +
                                (isActive
                                    ? "bg-[#E8B85C]/50 shadow-[0_0_0_3px_#1F4E8C]"
                                    : activeField !== null
                                      ? "bg-transparent"
                                      : "bg-[#FBE7B5]/45")
                            }
                        >
                            {showLabel && (
                                <span className="pointer-events-none absolute bottom-full left-0 mb-1 whitespace-nowrap bg-[#1F4E8C] px-1.5 py-0.5 font-heading text-[10px] uppercase tracking-wide text-white">
                                    {FIELD_LABELS[field]}
                                </span>
                            )}
                        </button>
                    );
                }),
            )}
        </div>
    );
}

export function LetterResultComponent({
    result,
    originalLetterText,
    originalFiles = [],
    originalFileType,
    sourceLayout = null,
    onStartAgain,
    onUpdateField,
}: LetterResultProps) {
    const [copied, setCopied] = useState(false);
    const [hover, setHover] = useState<Selection | null>(null);
    const [focus, setFocus] = useState<Selection | null>(null);
    const [pinned, setPinned] = useState<Selection | null>(null);
    const [pdfPageUrls, setPdfPageUrls] = useState<string[]>([]);
    const originalFile = originalFiles[0] ?? null;
    const originalFileUrls = useMemo(() => {
        if (
            typeof window === "undefined" ||
            originalFileType !== "image" ||
            originalFiles.length === 0
        ) {
            return [];
        }
        return originalFiles.map((file) => URL.createObjectURL(file));
    }, [originalFiles, originalFileType]);
    const letterBoxRef = useRef<HTMLDivElement>(null);
    const fileViewerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        return () => {
            originalFileUrls.forEach((url) => URL.revokeObjectURL(url));
        };
    }, [originalFileUrls]);

    useEffect(() => {
        if (!originalFile || originalFileType !== "pdf") return;

        let cancelled = false;
        let loadingTask: ReturnType<
            Awaited<ReturnType<typeof loadPdfjs>>["getDocument"]
        > | null = null;
        const urls: string[] = [];

        void (async () => {
            try {
                const pdfjs = await loadPdfjs();
                loadingTask = pdfjs.getDocument({
                    data: new Uint8Array(await originalFile.arrayBuffer()),
                });
                const pdf = await loadingTask.promise;
                const nextUrls: string[] = [];

                for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
                    if (cancelled) return;
                    const page = await pdf.getPage(pageNumber);
                    const baseViewport = page.getViewport({ scale: 1 });
                    const scale = Math.min(2, 1000 / Math.max(1, baseViewport.width));
                    const viewport = page.getViewport({ scale });
                    const canvas = document.createElement("canvas");
                    canvas.width = Math.max(1, Math.floor(viewport.width));
                    canvas.height = Math.max(1, Math.floor(viewport.height));
                    const context = canvas.getContext("2d");
                    if (!context) throw new Error("Canvas unavailable");
                    context.fillStyle = "#ffffff";
                    context.fillRect(0, 0, canvas.width, canvas.height);
                    await page.render({ canvas, viewport }).promise;
                    page.cleanup();

                    const blob = await new Promise<Blob | null>((resolve) =>
                        canvas.toBlob(resolve, "image/png"),
                    );
                    canvas.width = 0;
                    canvas.height = 0;
                    if (blob && !cancelled) {
                        const url = URL.createObjectURL(blob);
                        urls.push(url);
                        nextUrls.push(url);
                    }
                }

                if (!cancelled) setPdfPageUrls(nextUrls);
            } catch {
                if (!cancelled) setPdfPageUrls([]);
            }
        })();

        return () => {
            cancelled = true;
            urls.forEach((url) => URL.revokeObjectURL(url));
            void loadingTask?.destroy().catch(() => undefined);
        };
    }, [originalFile, originalFileType]);

    const editableData: Letter = result.data ?? EMPTY_LETTER;
    const sources: Sources = result.sources ?? EMPTY_SOURCES;
    const unverifiedSet = new Set<LetterField>(result.unverified ?? []);
    const markersByField = useMemo(() => {
        const markers: Partial<Record<LetterField, SourceMarker[]>> = {};
        if (!sourceLayout) return markers;
        for (const field of GROUNDED_FIELDS) {
            const source = sources[field]?.trim();
            if (!source) continue;
            const found = findSourceMarkers(sourceLayout, source);
            if (found.length > 0) markers[field] = found;
        }
        return markers;
    }, [sourceLayout, sources]);

    const reasonMap = new Map<string, string>();
    const generalReasons: string[] = [];
    for (const r of result.reasons ?? []) {
        if (r.field) reasonMap.set(r.field, r.message);
        else generalReasons.push(r.message);
    }

    const active = pinned ?? focus ?? hover;
    const activeField: LetterField | null = active?.field ?? null;
    const activeViaHighlight = active?.via === "highlight";

    const handleCopy = async () => {
        try {
            const payload = {
                status: result.status,
                data: editableData,
                sources,
                reasons: result.reasons,
                unverified: result.unverified,
            };
            await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch {
            alert("Failed to copy to clipboard");
        }
    };

    function scrollToHighlight(field: LetterField) {
        for (const box of [letterBoxRef.current, fileViewerRef.current]) {
            if (!box) continue;
            const el = box.querySelector(`[data-field="${field}"]`);
            if (!el) continue;
            const boxRect = box.getBoundingClientRect();
            const elRect = (el as HTMLElement).getBoundingClientRect();
            box.scrollTop += elRect.top - boxRect.top - boxRect.height / 2 + elRect.height / 2;
            return;
        }
    }

    const handleCardClick = (field: LetterField) => {
        const willPin = pinned?.field !== field;
        setPinned(willPin ? { field, via: "card" } : null);
        if (willPin) scrollToHighlight(field);
    };

    const handleHighlightClick = (field: LetterField) => {
        setPinned((prev) => (prev?.field === field ? null : { field, via: "highlight" }));
    };

    const renderFieldRow = (field: LetterField) => {
        const value = editableData[field];
        const reviewNote = reasonMap.get(field);
        const source = sources[field]?.trim() ?? "";
        const hasSource = source !== "";
        const isUnverified = unverifiedSet.has(field);
        const isEditable = Boolean(reviewNote) || isUnverified;
        const sourceLocatable =
            hasSource &&
            (sourceLayout && sourceLayout.length > 0
                ? (markersByField[field]?.length ?? 0) > 0
                : buildSourceRegex(source).test(originalLetterText));
        const isLongText =
            field === "summary" || field === "actionRequired" || field === "senderAddress";

        const pxClass = DETAIL_FIELDS.includes(field) ? "px-shadow" : "px-border";

        const isButton = hasSource && !isEditable;
        const isEmphasized = activeField === field && activeViaHighlight;

        const inner = (
            <>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-bold uppercase tracking-wide text-[#0F1F38]">
                        {FIELD_LABELS[field]}
                    </span>
                    <span className="flex items-center gap-1.5">
                        {(reviewNote || isUnverified) && (
                            <span className="inline-flex items-center gap-1 py-0.5 text-[11px] text-[#C8372D]">
                                Needs review
                                <span className="h-2.5 w-2.5 bg-[#C8372D]" />
                            </span>
                        )}
                        {hasSource && !reviewNote && !isUnverified && (
                            <span className="h-2.5 w-2.5 bg-[#E8B85C]" aria-hidden="true" />
                        )}
                    </span>
                </div>

                {reviewNote && (
                    <p className="mb-2 text-xs font-semibold text-[#C8372D] flex items-start gap-1.5">
                        <span aria-hidden>!</span>
                        <span>{reviewNote}</span>
                    </p>
                )}

                {isEditable ? (
                    <EditableField
                        field={field}
                        initialValue={toDraftValue(value)}
                        isLongText={isLongText}
                        onVerify={onUpdateField}
                    />
                ) : (
                    <div className="text-sm text-[#0F1F38] leading-relaxed">
                        {formatValue(field, value)}
                    </div>
                )}
            </>
        );

        const cardClasses =
            `${pxClass} p-4 text-left ` +
            (reviewNote || isUnverified ? "bg-[#FDECEC] " : "bg-[#FFFDF7] ") +
            (sourceLocatable ? "cursor-pointer hover:bg-[#DCE5EE] " : "") +
            (isEmphasized ? "bg-[#FBE7B5] " : "");

        if (isButton) {
            return (
                <button
                    key={field}
                    type="button"
                    onMouseEnter={() => setHover({ field, via: "card" })}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setFocus({ field, via: "card" })}
                    onBlur={() => setFocus(null)}
                    onClick={() => handleCardClick(field)}
                    className={cardClasses}
                >
                    {inner}
                </button>
            );
        }

        return (
            <div
                key={field}
                className={cardClasses}
                {...(sourceLocatable
                    ? {
                        onMouseEnter: () => setHover({ field, via: "card" }),
                        onMouseLeave: () => setHover(null),
                        onClick: (event: React.MouseEvent<HTMLDivElement>) => {
                            const target = event.target as HTMLElement;
                            if (
                                typeof target.closest === "function" &&
                                target.closest("input, textarea, button, a, label")
                            ) {
                                return;
                            }
                            handleCardClick(field);
                        },
                    }
                    : {})}
            >
                {inner}
            </div>
        );
    };

    return (
        <div className="flex flex-col gap-6 w-full">
            {/* Status & Actions Header */}
            <div className="px-border flex flex-wrap items-center justify-between gap-4 bg-[#FFFDF7] p-4">
                <div className="flex items-center gap-3">
                    <span
                        className={`inline-flex items-center px-3 py-1 text-xs font-bold uppercase tracking-wide ${result.status === "success"
                                ? "bg-[#1F4E8C] text-white"
                                : "bg-[#FFD166] text-[#0F1F38]"
                            }`}
                    >
                        {result.status === "success" ? "Verified" : "Needs Review"}
                    </span>
                    {result.status === "need_review" && (
                        <span className="text-xs text-zinc-600">
                            {result.data
                                ? "Review the fields marked below."
                                : "The letter could not be extracted. Try again with Start Again."}
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-5">
                    <button
                        type="button"
                        onClick={handleCopy}
                        className="px-shadow bg-[#FFFDF7] px-3 py-1.5 text-xs font-semibold text-[#0F1F38] transition-colors hover:bg-[#DCE5EE]"
                    >
                        {copied ? "Copied!" : "Copy Result"}
                    </button>
                    <button
                        type="button"
                        onClick={onStartAgain}
                        className="px-shadow bg-[#1D3557] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#2A4A73]"
                    >
                        Start Again
                    </button>
                </div>
            </div>

            {generalReasons.length > 0 && (
                <div
                    role="alert"
                    className="px-border px-error flex flex-col gap-1 bg-[#FDEDEA] p-4 text-[#0F1F38]"
                >
                    {generalReasons.map((reason, index) => (
                        <p key={index} className="text-sm font-semibold text-[#C8372D]">
                            {reason}
                        </p>
                    ))}
                </div>
            )}

            {/* Key Extracts (Summary & Action Required) */}
            <section className="px-border bg-[#DCE5EE] p-5">
                <div className="mb-4 flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center bg-[#1D3557] text-sm font-bold text-white">✦</span>
                    <h3 className="font-heading text-sm font-normal uppercase tracking-wide text-[#0F1F38]">Key Extracts</h3>
                </div>
                <div className="grid gap-5">
                    {KEY_FIELDS.map((field) => renderFieldRow(field))}
                </div>
            </section>

            {/* Original Letter Viewer */}
            <section className="flex flex-col gap-2">
                <h3 className="font-heading text-sm font-normal uppercase tracking-wide text-[#0F1F38]">Original Letter</h3>
                {originalFile && sourceLayout && sourceLayout.length > 0 ? (
                    <div className="flex flex-col gap-2">
                        <p className="break-all text-xs text-zinc-600">
                            {originalFiles.map((file) => file.name).join(", ")}
                        </p>
                        {originalFileType === "image" ? (
                            <div
                                ref={fileViewerRef}
                                className="flex max-h-96 flex-col gap-4 overflow-y-auto"
                            >
                                {originalFiles.map((file, index) => (
                                    <div
                                        key={`${file.name}-${index}`}
                                        className="relative w-full border-2 border-[#0F1F38] bg-[#FFFDF7]"
                                    >
                                        {/* Blob preview of the user's local file. */}
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={originalFileUrls[index]}
                                            alt={
                                                originalFiles.length > 1
                                                    ? `Original photo ${index + 1}: ${file.name}`
                                                    : `Original photo: ${file.name}`
                                            }
                                            className="block h-auto w-full"
                                        />
                                        <MarkerOverlay
                                            pageIndex={index}
                                            markersByField={markersByField}
                                            activeField={activeField}
                                            onHover={(field) =>
                                                setHover(
                                                    field ? { field, via: "highlight" } : null,
                                                )
                                            }
                                            onFocus={(field) =>
                                                setFocus(
                                                    field ? { field, via: "highlight" } : null,
                                                )
                                            }
                                            onClick={handleHighlightClick}
                                        />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div
                                ref={fileViewerRef}
                                className="flex max-h-96 flex-col gap-4 overflow-y-auto"
                            >
                                {pdfPageUrls.length === 0 ? (
                                    <p className="text-xs text-zinc-600">Loading PDF preview…</p>
                                ) : (
                                    pdfPageUrls.map((url, index) => (
                                        <div
                                            key={url}
                                            className="relative w-full border-2 border-[#0F1F38] bg-[#FFFDF7]"
                                        >
                                            {/* Rendered PDF page preview. */}
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={url}
                                                alt={`Original PDF: ${originalFile.name} page ${index + 1}`}
                                                className="block h-auto w-full"
                                            />
                                            <MarkerOverlay
                                                pageIndex={index}
                                                markersByField={markersByField}
                                                activeField={activeField}
                                                onHover={(field) =>
                                                    setHover(
                                                        field ? { field, via: "highlight" } : null,
                                                    )
                                                }
                                                onFocus={(field) =>
                                                    setFocus(
                                                        field ? { field, via: "highlight" } : null,
                                                    )
                                                }
                                                onClick={handleHighlightClick}
                                            />
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </div>
                ) : (
                    <LetterHighlighter
                        letterText={originalLetterText}
                        sources={sources}
                        activeField={activeField}
                        activeLabel={activeField ? FIELD_LABELS[activeField] : null}
                        boxRef={letterBoxRef}
                        onHover={(field) => setHover(field ? { field, via: "highlight" } : null)}
                        onFocus={(field) => setFocus(field ? { field, via: "highlight" } : null)}
                        onClick={handleHighlightClick}
                    />
                )}
            </section>

            {/* Detailed Fields */}
            <section className="flex flex-col gap-2">
                <h3 className="font-heading text-sm font-normal uppercase tracking-wide text-[#0F1F38]">Detailed Fields</h3>
                <div className="grid gap-5 sm:grid-cols-2">
                    {DETAIL_FIELDS.map((field) => renderFieldRow(field))}
                </div>
            </section>

            {/* Attribution */}
            <div className="flex items-center justify-center gap-1.5 font-heading text-xs font-normal text-zinc-600">
                <span aria-hidden="true">✦</span>
                Powered by Gemini
            </div>
        </div>
    );
}
