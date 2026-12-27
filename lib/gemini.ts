import { createGoogleGenerativeAI } from "@ai-sdk/google";
import {
  generateText,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
} from "ai";
import "server-only";
import { normalizeLetter } from "./normalize";
import { LETTER_EXTRACTION_PROMPT } from "./prompt";
import { redactIbans } from "./redact";
import { type LetterInput, type LetterResult, letterSchema, rawLetterSchema } from "./schema";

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

export async function extractLetter(text: string): Promise<LetterResult> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set");
  }

  const google = createGoogleGenerativeAI({ apiKey });

  try {
    const { output } = await generateText({
      model: google("gemini-3.5-flash-lite"),
      instructions: LETTER_EXTRACTION_PROMPT,
      prompt: `<letter>\n${redactIbans(text)}\n</letter>`,
      output: Output.object({ schema: rawLetterSchema }),
    });

    return toResult(output);
  } catch (error) {
    if (
      NoObjectGeneratedError.isInstance(error) ||
      NoOutputGeneratedError.isInstance(error)
    ) {
      return {
        status: "need_review",
        data: null,
        reasons: ["The model did not return a valid letter"],
      };
    }
    throw error;
  }
}