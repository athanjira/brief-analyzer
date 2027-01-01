"use client";

import { useRef, useState } from "react";
import { MAX_FILE_BYTES } from "@/lib/pdf";

interface InputLetterFormProps {
    onSubmitText: (letterText: string) => void;
    onSubmitPdf: (file: File) => void;
    onSubmitImage: (file: File) => void;
    isLoading: boolean;
    initialValue?: string;
}

const MAX_LENGTH = 20_000;

type FileValidation =
    | { ok: true; source: "pdf" | "image" }
    | { ok: false; message: string };

const PDF_TYPES = ["application/pdf"];
const IMAGE_TYPES = ["image/jpeg", "image/png"];
const HEIC_TYPES = ["image/heic", "image/heif"];
const PDF_EXTENSIONS = [".pdf"];
const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png"];
const HEIC_EXTENSIONS = [".heic", ".heif"];

function hasExtension(name: string, extensions: string[]): boolean {
    const lower = name.toLowerCase();
    return extensions.some((ext) => lower.endsWith(ext));
}

function validateFile(file: File): FileValidation {
    if (file.size > MAX_FILE_BYTES) {
        return {
            ok: false,
            message: `The file is larger than ${MAX_FILE_BYTES / (1024 * 1024)} MB`,
        };
    }

    const isPdf = PDF_TYPES.includes(file.type) || hasExtension(file.name, PDF_EXTENSIONS);
    const isImage = IMAGE_TYPES.includes(file.type) || hasExtension(file.name, IMAGE_EXTENSIONS);
    const isHeic = HEIC_TYPES.includes(file.type) || hasExtension(file.name, HEIC_EXTENSIONS);

    if (isHeic) {
        return {
            ok: false,
            message: "HEIC photos aren't supported yet. Export the photo as JPEG/PNG or upload a PDF.",
        };
    }
    if (isPdf) return { ok: true, source: "pdf" };
    if (isImage) return { ok: true, source: "image" };
    return {
        ok: false,
        message: "Unsupported file type. Upload a PDF or a JPEG/PNG photo.",
    };
}

export function InputLetterForm({
    onSubmitText,
    onSubmitPdf,
    onSubmitImage,
    isLoading,
    initialValue = "",
}: InputLetterFormProps) {
    const [letterText, setLetterText] = useState(initialValue);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [pasteError, setPasteError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const trimmedText = letterText.trim();
    const textError = trimmedText.length > MAX_LENGTH
            ? `The letter is longer than ${MAX_LENGTH} characters`
            : null;
    const fileValidation = selectedFile ? validateFile(selectedFile) : null;
    const fileError = fileValidation && !fileValidation.ok ? fileValidation.message : null;
    const hasText = trimmedText.length > 0;
    const canSubmit = !isLoading && (
        selectedFile
            ? fileValidation?.ok === true
            : hasText && textError === null
    );

    const setFile = (file: File | null) => {
        setSelectedFile(file);
    };

    const handleTextChange = (value: string) => {
        setPasteError(null);
        setLetterText(value);
        if (value && selectedFile) {
            setFile(null);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        if (file) setLetterText("");
        setFile(file);
    };

    const handlePaste = async () => {
        setPasteError(null);
        try {
            const clipboardText = await navigator.clipboard.readText();
            if (!clipboardText.trim()) {
                setPasteError("Clipboard is empty");
                return;
            }
            const nextText = letterText.trim()
                ? `${letterText}\n${clipboardText}`
                : clipboardText;
            handleTextChange(nextText);
        } catch {
            setPasteError("Couldn't read clipboard — use Ctrl/Cmd+V instead.");
        }
    };

    const handleRemoveFile = () => {
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0] ?? null;
        if (file) {
            setLetterText("");
            setFile(file);
        }
    };

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setIsDragging(false);
    };

    const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!canSubmit) return;
        if (selectedFile) {
            if (fileValidation?.ok && fileValidation.source === "image") {
                onSubmitImage(selectedFile);
            } else {
                onSubmitPdf(selectedFile);
            }
        } else {
            onSubmitText(trimmedText);
        }
    };

    const handleReset = () => {
        setLetterText("");
        setPasteError(null);
        handleRemoveFile();
    };

    const dropzoneColors = isDragging
        ? "outline-[#1D3557] bg-[#DCE5EE]"
        : fileError
            ? "outline-[#C8372D] bg-[#FFFDF7]"
            : fileValidation?.ok
                ? "outline-[#2F7D4F] bg-[#F1F8F3]"
                : "outline-[#0F1F38] bg-[#FFFDF7]";

    return (
        <form
            onSubmit={handleSubmit}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => e.preventDefault()}
            className="flex flex-col gap-5 w-full"
        >
            <div className="grid items-stretch gap-5 md:grid-cols-2">
                <div className="flex flex-col gap-3">
                    <div className="flex h-7 items-center justify-between gap-2">
                        <label
                            htmlFor="letter-textarea"
                            className="font-heading text-sm font-normal text-[#0F1F38]"
                        >
                            Paste Letter
                        </label>
                        <button
                            type="button"
                            onClick={handlePaste}
                            disabled={isLoading}
                            className="px-shadow shrink-0 bg-[#FFFDF7] px-2.5 py-1 text-xs font-medium text-[#0F1F38] transition-colors hover:bg-[#DCE5EE] disabled:opacity-50"
                        >
                            Paste
                        </button>
                    </div>
                    <textarea
                        id="letter-textarea"
                        value={letterText}
                        onChange={(e) => handleTextChange(e.target.value)}
                        placeholder="Paste an official notice, billing statement, formal letter or correspondence here..."
                        rows={10}
                        disabled={isLoading}
                        className="px-border w-full min-h-60 flex-1 resize-none rounded-none border-[1.5px] border-[#0F1F38] bg-[#FFFDF7] p-4 text-sm text-[#0F1F38] placeholder:text-zinc-400 disabled:opacity-50"
                    />
                    <div className="flex min-h-11 items-start justify-between gap-2 text-xs text-zinc-600">
                        <span className="shrink-0">
                            {trimmedText.length} / {MAX_LENGTH} characters
                        </span>
                        {(pasteError || textError) && !selectedFile && (
                            <span className="text-right text-[#C8372D]">
                                {pasteError ?? textError}
                            </span>
                        )}
                    </div>
                </div>

                <div className="flex flex-col gap-3">
                    <div className="flex h-7 items-center">
                        <span className="font-heading text-sm font-normal text-[#0F1F38]">
                            Or Upload a PDF / Photo
                        </span>
                    </div>
                    <div
                        role="button"
                        tabIndex={0}
                        aria-label="Upload a PDF or photo. Drag and drop a file here, or press Enter to browse."
                        onClick={() => !isLoading && fileInputRef.current?.click()}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                if (!isLoading) fileInputRef.current?.click();
                            }
                        }}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        className={`flex min-h-60 flex-1 cursor-pointer flex-col items-center justify-center gap-3 border-0 outline-[3px] outline-dashed outline-offset-0 p-5 text-center transition-colors ${dropzoneColors}`}
                    >
                        <input
                            ref={fileInputRef}
                            id="letter-file"
                            type="file"
                            accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                            onChange={handleFileChange}
                            disabled={isLoading}
                            className="sr-only"
                            tabIndex={-1}
                        />
                        {selectedFile ? (
                            <div
                                className="flex w-full flex-col items-center gap-2"
                                onClick={(e) => e.stopPropagation()}
                            >
                                {fileValidation?.ok && (
                                    <span
                                        aria-hidden="true"
                                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2F7D4F] text-white"
                                    >
                                        <svg
                                            viewBox="0 0 8 8"
                                            className="h-4 w-4"
                                            fill="currentColor"
                                            shapeRendering="crispEdges"
                                        >
                                            <path d="M6 1h2v1H6zM5 2h2v1H5zM4 3h2v1H4zM0 4h1v1H0zM3 4h2v1H3zM0 5h4v1H0zM1 6h3v1H1zM2 7h1v1H2z" />
                                        </svg>
                                    </span>
                                )}
                                <p className="w-full break-all text-sm font-medium text-[#0F1F38]">
                                    {selectedFile.name}
                                </p>
                                <p className="text-xs text-zinc-600">
                                    {(selectedFile.size / 1024).toFixed(0)} KB
                                </p>
                                {fileValidation?.ok && (
                                    <p className="text-xs font-medium text-[#2F7D4F]">
                                        File selected — ready to analyze
                                    </p>
                                )}
                                <button
                                    type="button"
                                    onClick={handleRemoveFile}
                                    disabled={isLoading}
                                    className="mt-1 text-xs font-medium text-[#1D3557] underline disabled:opacity-50"
                                >
                                    Remove
                                </button>
                            </div>
                        ) : (
                            <>
                                <p className="text-sm font-medium text-[#0F1F38]">
                                    Drag &amp; drop a PDF or photo here
                                </p>
                                <p className="text-xs text-zinc-600">
                                    or click to browse — PDF, JPEG, or PNG, up to{" "}
                                    {MAX_FILE_BYTES / (1024 * 1024)} MB
                                </p>
                            </>
                        )}
                    </div>
                    <div className="flex min-h-11 items-start justify-end text-xs">
                        {fileError ? (
                            <span className="text-right text-[#C8372D]">{fileError}</span>
                        ) : (
                            <span className="text-right text-zinc-600">
                                The file is read in your browser. Only the extracted text is sent for analysis.
                            </span>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-5 justify-end">
                <button
                    type="button"
                    onClick={handleReset}
                    disabled={isLoading || (letterText.length === 0 && !selectedFile)}
                    className="px-shadow bg-[#FFFDF7] px-4 py-2 text-sm font-medium text-[#0F1F38] transition-colors hover:bg-[#DCE5EE] disabled:opacity-50"
                >
                    Reset
                </button>
                <button
                    type="submit"
                    disabled={!canSubmit}
                    className="flex items-center gap-2 px-shadow bg-[#1D3557] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2A4A73] disabled:opacity-50"
                >
                    {isLoading ? (
                        <>
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                            Analyzing...
                        </>
                    ) : (
                        "Analyze Letter"
                    )}
                </button>
            </div>
        </form>
    );
}
