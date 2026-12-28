import "server-only";

import { createGoogleGenerativeAI } from "@ai-sdk/google";
import {
  generateText,
  ModelMessage,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
} from "ai";
import { findUngrounded } from "./grounding";
import { normalizeLetter } from "./normalize";
import { LETTER_EXTRACTION_PROMPT } from "./prompt";
import { redactIbans } from "./redact";
import { type LetterInput, type LetterResult, letterSchema, rawLetterSchema } from "./schema";

const MAX_ATTEMPTS = 3;

const HINTS: Record<string, string> = {
  letterDate: "Copy a calendar date exactly as written.",
  deadline: "Copy a calendar date exactly as written. Never calculate one.",
  amount: "Copy only the number and currency as written.",
  sender: "Copy the sender's name from the letter.",
  summary: "Write one or two sentences.",
};

function toResult(raw: LetterInput): LetterResult {
  const normalized = normalizeLetter(raw);
  const result = letterSchema.safeParse(normalized);

  if (result.success) {
    return { status: "success", data: result.data, reasons: null };
  }

  const fields: Record<string, unknown> = { ...normalized };
  const reasons = result.error.issues.map((issue) => {
    const field = String(issue.path[0]);
    const reason = `${field}: ${issue.message} (got ${JSON.stringify(fields[field])})`;
    fields[field] = null;
    return reason;
  });

  const partial = letterSchema.safeParse(fields);
  return { status: "need_review", data: partial.data ?? null, reasons };
}

/** Adds a reason for every value that isn't written in the letter. */
function checkGrounding(
  result: LetterResult,
  raw: LetterInput,
  letterText: string,
): LetterResult {
  const reasons = result.reasons ?? [];
  const missing = findUngrounded(raw, letterText)
    .filter((field) => !reasons.some((r) => r.startsWith(`${field}:`)))
    .map(
      (field) =>
        `${field}: not found in the letter (got ${JSON.stringify(raw[field])})`,
    );
  if (missing.length === 0) return result;

  return {
    status: "need_review",
    data: result.data,
    reasons: [...reasons, ...missing],
  };
}

function describeProblems(raw: LetterInput) {
  const check = letterSchema.safeParse(normalizeLetter(raw));

  return (check.error?.issues ?? [])
    .map(({ path }) => {
      const field = String(path[0]) as keyof LetterInput;
      const hint = HINTS[field] ?? "Copy it from the letter.";
      return `- ${field}: ${JSON.stringify(raw[field])} was rejected. ${hint}`;
    })
    .join("\n");
}

function flagDropped(
  result: LetterResult,
  rejected: Map<string, string>,
): LetterResult {
  if (!result.data) return result;

  const data: Record<string, unknown> = result.data;
  const reasons = [...(result.reasons ?? [])];

  for (const [field, reason] of rejected) {
    const reported = reasons.some((r) => r.startsWith(`${field}:`));
    if (data[field] === null && !reported) reasons.push(reason);
  }

  return reasons.length
    ? { status: "need_review", data: result.data, reasons }
    : result;
}

/** Prefers success, then having data, fewer problems and more filled fields. */
function isBetter(next: LetterResult, best: LetterResult | null) {
  if (!best || next.status === "success") return true;

  // only one of them has data: the one with data wins
  if (!next.data !== !best.data) return next.data !== null;

  const problems = (r: LetterResult) => r.reasons?.length ?? 0;
  if (problems(next) !== problems(best)) return problems(next) < problems(best);

  const filled = (r: LetterResult) =>
    Object.values(r.data ?? {}).filter((value) => value !== null).length;
  return filled(next) > filled(best);
}

export async function extractLetter(text: string): Promise<LetterResult> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set");
  }

  const google = createGoogleGenerativeAI({ apiKey });

  const redacted = redactIbans(text);
  const letter: ModelMessage = {
    role: "user",
    content: `<letter>\n${redacted}\n</letter>`,
  };
  let messages: ModelMessage[] = [letter];
  let best: LetterResult | null = null;
  let bestRaw: LetterInput | null = null;
  const rejected = new Map<string, string>();

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let reply: string;
    let problems: string;

    try {
      const { output } = await generateText({
        model: google("gemini-3.5-flash-lite"),
        instructions: LETTER_EXTRACTION_PROMPT,
        messages,
        output: Output.object({ schema: rawLetterSchema }),
      });

      const checked = toResult(output);
      const result = flagDropped(checked, rejected);
      if (isBetter(result, best)) {
        best = result;
        bestRaw = output;
      }
      if (checked.status === "success") break;

      for (const reason of checked.reasons) {
        const field = reason.split(":")[0];
        if (!rejected.has(field)) rejected.set(field, reason);
      }

      reply = JSON.stringify(output);
      problems = describeProblems(output);
    } catch (error) {
      // no output to parse at all
      if (NoOutputGeneratedError.isInstance(error)) break;

      // some other failure, e.g. network, API key or rate limit:
      // keep an earlier result if there is one, otherwise pass the error on
      if (!NoObjectGeneratedError.isInstance(error)) {
        if (!best) throw error;
        console.warn("Retry failed:", error instanceof Error ? error.message : error);
        break;
      }

      const cause = error.cause instanceof Error ? error.cause.message : error.message;
      reply = error.text || "{}";
      problems = cause;
    }

    // only the latest attempt is sent back, so the request doesn't keep growing
    messages = [
      letter,
      { role: "assistant", content: reply },
      {
        role: "user",
        content: `Your answer had these problems:\n${problems}\n\nReturn the whole object again. Fix only these fields and keep the others. Do not guess.`,
      },
    ];
  }

  if (!best || !bestRaw) {
    return {
      status: "need_review",
      data: null,
      reasons: ["The model did not return a valid letter"],
    };
  }

  return checkGrounding(best, bestRaw, redacted);
}