"use client";

import { useState } from "react";

interface InputLetterFormProps {
    onSubmit: (letterText: string) => void;
    isLoading: boolean;
    initialValue?: string;
}

const MAX_LENGTH = 20_000;

export function InputLetterForm({
    onSubmit,
    isLoading,
    initialValue = "",
}: InputLetterFormProps) {
    const [letterText, setLetterText] = useState(initialValue);

    const trimmedText = letterText.trim();
    const error = trimmedText.length === 0
            ? "Letter text is required"
            : trimmedText.length > MAX_LENGTH
                ? `The letter is longer than ${MAX_LENGTH} characters`
                : null;

    const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (error || isLoading) return;
        onSubmit(trimmedText);
    };

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 w-full">
            <div className="flex flex-col gap-2">
                <label
                    htmlFor="letter-textarea"
                    className="font-heading text-sm font-normal text-[#0F1F38]"
                >
                    Paste Letter / Correspondence Text
                </label>
                <textarea
                    id="letter-textarea"
                    value={letterText}
                    onChange={(e) => setLetterText(e.target.value)}
                    placeholder="Paste an official notice, billing statement, formal letter or correspondence here..."
                    rows={10}
                    disabled={isLoading}
                    className="px-border w-full rounded-none border-[1.5px] border-[#0F1F38] bg-[#FFFDF7] p-4 text-sm text-[#0F1F38] placeholder:text-zinc-400 disabled:opacity-50"
                />
                <div className="mt-2 flex justify-between items-center text-xs text-zinc-600">
                    <span>
                        {trimmedText.length} / {MAX_LENGTH} characters
                    </span>
                    {error && <span className="text-[#C8372D]">{error}</span>}
                </div>
            </div>

            <div className="flex items-center gap-5 justify-end">
                <button
                    type="button"
                    onClick={() => setLetterText("")}
                    disabled={isLoading || letterText.length === 0}
                    className="px-shadow bg-[#FFFDF7] px-4 py-2 text-sm font-medium text-[#0F1F38] transition-colors hover:bg-[#DCE5EE] disabled:opacity-50"
                >
                    Reset
                </button>
                <button
                    type="submit"
                    disabled={isLoading || error !== null}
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