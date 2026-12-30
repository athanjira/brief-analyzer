import "server-only";

import { createGoogleGenerativeAI } from "@ai-sdk/google";
import {
  generateText,
  ModelMessage,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
} from "ai";
import { findUnverified } from "./grounding";
import { normalizeLetter } from "./normalize";
import { LETTER_EXTRACTION_PROMPT } from "./prompt";
import { redactIbans } from "./redact";
import {
  type LetterField,
  type LetterInput,
  type LetterResult,
  type OriginalValues,
  type ReviewReason,
  type Sources,
  GROUNDED_FIELDS,
  letterFieldSchema,
  letterSchema,
  rawLetterSchema,
} from "./schema";

const MAX_ATTEMPTS = 3;

const HINTS: Partial<Record<LetterField, string>> = {
  letterDate: "Copy a calendar date exactly as written.",
  deadline: "Copy a calendar date exactly as written. Never calculate one.",
  amount: "Copy only the number and currency as written.",
  sender: "Copy the sender's name from the letter.",
  summary: "Write one or two sentences.",
};

const ALL_FIELDS = letterFieldSchema.options;

function splitRaw(raw: LetterInput): { values: Record<string, unknown>; sources: Sources } {
  const values: Record<string, unknown> = {};
  const sources: Record<string, string | null> = {};

  for (const field of ALL_FIELDS) {
    const entry = raw[field];
    values[field] = entry?.value ?? null;
    sources[field] = entry?.source?.trim() || null;
  }

  return { values, sources: sources as Sources };
}

function toOriginalValues(values: Record<string, unknown> | null): OriginalValues {
  return Object.fromEntries(
    GROUNDED_FIELDS.map((field) => [
      field,
      (typeof values?.[field] === "string" ? values[field] : "")?.trim() || null,
    ]),
  ) as OriginalValues;
}

function toResult(raw: LetterInput): LetterResult {
  const { values, sources } = splitRaw(raw);
  const normalized = normalizeLetter(values);
  const result = letterSchema.safeParse(normalized);
  const originalValues = toOriginalValues(values);

  if (result.success) {
    return {
      status: "success",
      data: result.data,
      sources,
      originalValues,
      reasons: [],
      unverified: [],
    };
  }

  const fields: Record<string, unknown> = { ...normalized };
  const reasons: ReviewReason[] = result.error.issues.map((issue) => {
    const field = String(issue.path[0]) as LetterField;
    const reason = {
      field,
      message: `${issue.message} (got ${JSON.stringify(fields[field])})`,
    };
    fields[field] = null;
    return reason;
  });

  const partial = letterSchema.safeParse(fields);
  return {
    status: "need_review",
    data: partial.data ?? null,
    sources,
    originalValues,
    reasons,
    unverified: [],
  };
}

/** Marks fields whose value or source is not backed by the letter. */
function checkUnverified(result: LetterResult, raw: LetterInput, letterText: string): LetterResult {
  if (!result.data) return result;

  const unverified = findUnverified(raw, result.data, letterText);

  if (unverified.length === 0) return { ...result, unverified: [] };

  return {
    ...result,
    status: "need_review",
    unverified: unverified as LetterField[],
  };
}

function describeProblems(raw: LetterInput, skip: LetterField[] = []) {
  const { values } = splitRaw(raw);
  const check = letterSchema.safeParse(normalizeLetter(values));

  return (check.error?.issues ?? [])
    .filter(({ path }) => !skip.includes(String(path[0]) as LetterField))
    .map(({ path }) => {
      const field = String(path[0]) as keyof LetterInput;
      const hint = HINTS[field] ?? "Copy it from the letter.";
      return `- ${field}: ${JSON.stringify(values[field])} was rejected. ${hint}`;
    })
    .join("\n");
}

function flagDropped(
  result: LetterResult,
  rejected: Map<LetterField, ReviewReason>,
): LetterResult {
  if (!result.data) return result;

  const data: Record<string, unknown> = result.data;
  const reasons = [...result.reasons];

  for (const [field, reason] of rejected) {
    const reported = reasons.some((r) => r.field === field);
    if (data[field] === null && !reported) reasons.push(reason);
  }

  return reasons.length
    ? { ...result, status: "need_review", reasons }
    : result;
}

/** Prefers success, then having data, fewer problems and more filled fields. */
function isBetter(next: LetterResult, best: LetterResult | null) {
  if (!best || next.status === "success") return true;

  // only one of them has data: the one with data wins
  if (!next.data !== !best.data) return next.data !== null;

  const problems = (r: LetterResult) => r.reasons.length;
  if (problems(next) !== problems(best)) return problems(next) < problems(best);

  const filled = (r: LetterResult) =>
    Object.values(r.data ?? {}).filter((value) => value !== null).length;
  return filled(next) > filled(best);
}

export async function extractLetter(
  text: string,
  signal?: AbortSignal,
): Promise<LetterResult> {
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
  const rejected = new Map<LetterField, ReviewReason>();

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let reply: string;
    let problems: string;

    try {
      signal?.throwIfAborted();
      const { output } = await generateText({
        model: google("gemini-3.5-flash-lite"),
        instructions: LETTER_EXTRACTION_PROMPT,
        messages,
        output: Output.object({ schema: rawLetterSchema }),
        abortSignal: signal,
      });

      const checked = toResult(output);
      const result = flagDropped(checked, rejected);
      if (isBetter(result, best)) {
        best = result;
        bestRaw = output;
      }
      if (checked.status === "success") break;

      for (const reason of checked.reasons) {
        if (reason.field && !rejected.has(reason.field)) {
          rejected.set(reason.field, reason);
        }
      }

      if (checked.reasons.every((reason) => reason.field === "sender")) break;

      reply = JSON.stringify(output);
      problems = describeProblems(output, ["sender"]);
    } catch (error) {
      if (signal?.aborted) {
        if (signal.reason?.name === "TimeoutError" && best) break;
        throw signal.reason ?? error;
      }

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
      sources: emptySources(),
      originalValues: toOriginalValues(null),
      reasons: [
        {
          field: null,
          message: "The model did not return a valid letter.",
        },
      ],
      unverified: [],
    };
  }

  return checkUnverified(best, bestRaw, redacted);
}

function emptySources(): Sources {
  return Object.fromEntries(ALL_FIELDS.map((field) => [field, null])) as Sources;
}
