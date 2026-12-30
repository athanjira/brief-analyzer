import {
  generateText,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
} from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { extractLetter } from "./gemini";

vi.mock("server-only", () => ({}));
vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  generateText: vi.fn(),
}));

const mock = vi.mocked(generateText);

const field = (value: string | null, source: string | null = value) => ({
  value,
  source,
});

const output = {
  sender: field("A GmbH"),
  senderAddress: field(null),
  senderPhone: field(null),
  senderEmail: field(null),
  letterDate: field(null),
  deadline: field("bald"),
  amount: field(null),
  referenceNumber: field(null),
  summary: field("Bill", null),
  actionRequired: field(null),
};

// contains every value the mocked replies use
const LETTER = "A GmbH\nBitte zahlen Sie bald, spätestens bis 31.01.2027.";

const reply = (value: object) => ({ output: value }) as never;
const invalid = () =>
  new NoObjectGeneratedError({ text: "nope" } as never);
const noOutput = () =>
  ({
    get output(): never {
      throw new NoOutputGeneratedError();
    },
  }) as never;
const messagesOf = (call: number) => mock.mock.calls[call][0].messages!;

describe("extractLetter", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "test");
    mock.mockReset();
  });

  it("throws without an API key, before calling Gemini", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(extractLetter(LETTER)).rejects.toThrow(
      "GEMINI_API_KEY is not set",
    );
    expect(mock).not.toHaveBeenCalled();
  });

  it("passes the abort signal to Gemini", async () => {
    const controller = new AbortController();
    mock.mockResolvedValue(reply({ ...output, deadline: field(null) }));
    await extractLetter(LETTER, controller.signal);
    expect(mock.mock.calls[0][0].abortSignal).toBe(controller.signal);
  });

  it("does not call Gemini when already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      extractLetter(LETTER, controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(mock).not.toHaveBeenCalled();
  });

  it("does not retry or return an earlier result after being aborted", async () => {
    const controller = new AbortController();
    mock.mockResolvedValueOnce(reply(output));
    mock.mockImplementationOnce(async () => {
      controller.abort();
      throw new DOMException("The operation was aborted", "AbortError");
    });

    await expect(
      extractLetter(LETTER, controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it("does not retry when there is no output", async () => {
    mock.mockResolvedValue(noOutput());
    const result = await extractLetter(LETTER);
    expect(mock).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ status: "need_review", data: null });
  });

  it("keeps the earlier result if a retry has no output", async () => {
    mock
      .mockResolvedValueOnce(reply(output))
      .mockResolvedValueOnce(noOutput());
    const result = await extractLetter(LETTER);
    expect(mock).toHaveBeenCalledTimes(2);
    expect(result.data?.sender).toBe("A GmbH");
  });

  it("redacts the letter before sending it", async () => {
    mock.mockResolvedValue(reply({ ...output, deadline: field(null) }));
    await extractLetter("IBAN DE89 3704 0044 0532 0130 00");
    expect(messagesOf(0)[0].content).toBe("<letter>\nIBAN [IBAN]\n</letter>");
  });

  it("tries three times on invalid output", async () => {
    mock.mockRejectedValue(invalid());
    const result = await extractLetter(LETTER);
    expect(mock).toHaveBeenCalledTimes(3);
    expect(result).toMatchObject({ status: "need_review", data: null });
  });

  it("sends the problems back", async () => {
    mock.mockResolvedValue(reply(output));
    await extractLetter(LETTER);
    expect(messagesOf(1)[2].content).toContain('deadline: "bald" was rejected');
    expect(messagesOf(1)[2].content).not.toContain("null");
  });

  it("keeps need_review if a rejected value is dropped", async () => {
    mock
      .mockResolvedValueOnce(reply(output))
      .mockResolvedValueOnce(reply({ ...output, deadline: field(null) }));
    const result = await extractLetter(LETTER);
    expect(mock).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({
      status: "need_review",
      data: { deadline: null },
      originalValues: { deadline: "bald" },
      reasons: [
        { field: "deadline", message: 'Invalid ISO date (got "bald")' },
      ],
    });
  });

  it("succeeds if a retry fixes the value", async () => {
    mock
      .mockResolvedValueOnce(reply(output))
      .mockResolvedValueOnce(reply({ ...output, deadline: field("31.01.2027") }));
    const result = await extractLetter(LETTER);
    expect(result.status).toBe("success");
  });

  it("returns the earlier result if a retry throws", async () => {
    mock
      .mockResolvedValueOnce(reply(output))
      .mockRejectedValueOnce(new Error("boom"));
    const result = await extractLetter(LETTER);
    expect(result.data?.sender).toBe("A GmbH");
  });

  it("throws if the first attempt throws", async () => {
    mock.mockRejectedValue(new Error("boom"));
    await expect(extractLetter(LETTER)).rejects.toThrow("boom");
  });

  it("flags a value whose source does not contain it", async () => {
    const feeLetter = "A GmbH\nMahngebühr 5,00 €, gesamt 84,20 €.";
    mock.mockResolvedValue(
      reply({ ...output, deadline: field(null), amount: field("5,00 €", "84,20 €") }),
    );
    const result = await extractLetter(feeLetter);
    expect(mock).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      status: "need_review",
      data: { amount: 5 },
      originalValues: { amount: "5,00 €" },
      unverified: ["amount"],
    });
  });

  it("flags a source that is not in the letter, without retrying", async () => {
    mock.mockResolvedValue(reply({ ...output, deadline: field("28.02.2027") }));
    const result = await extractLetter(LETTER);
    expect(mock).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      status: "need_review",
      data: { deadline: "2027-02-28" },
      originalValues: { deadline: "28.02.2027" },
      unverified: ["deadline"],
    });
  });

  it("gives one reason for a value that is invalid and not in the letter", async () => {
    mock.mockResolvedValue(reply({ ...output, deadline: field("irgendwann") }));
    const result = await extractLetter(LETTER);
    expect(result).toMatchObject({
      data: { deadline: null },
      originalValues: { deadline: "irgendwann" },
      reasons: [
        {
          field: "deadline",
          message: 'Invalid ISO date (got "irgendwann")',
        },
      ],
    });
  });

  it("returns the original wording next to the normalized value", async () => {
    mock.mockResolvedValue(
      reply({ ...output, deadline: field("31. Januar 2027"), summary: field("Bill", null) }),
    );
    const result = await extractLetter("A GmbH\nFrist: 31. Januar 2027.");
    expect(result).toMatchObject({
      status: "success",
      data: { deadline: "2027-01-31" },
      originalValues: { deadline: "31. Januar 2027" },
      reasons: [],
    });
  });

  it("keeps the other fields and flags a missing sender without retrying", async () => {
    mock.mockResolvedValue(reply({ ...output, sender: field(null), deadline: field(null) }));
    const result = await extractLetter(LETTER);
    expect(mock).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      status: "need_review",
      data: { sender: null, summary: "Bill" },
      originalValues: { sender: null },
      reasons: [{ field: "sender" }],
      unverified: [],
    });
  });

  it("treats an empty sender like a missing one", async () => {
    mock.mockResolvedValue(reply({ ...output, sender: field(""), deadline: field(null) }));
    const result = await extractLetter(LETTER);
    expect(mock).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      status: "need_review",
      data: { sender: null, summary: "Bill" },
      reasons: [{ field: "sender" }],
    });
  });

  it("does not ask Gemini to fix a missing sender when retrying other fields", async () => {
    mock
      .mockResolvedValueOnce(reply({ ...output, sender: field(null), deadline: field("bald") }))
      .mockResolvedValueOnce(reply({ ...output, sender: field(null), deadline: field("31.01.2027") }));
    const result = await extractLetter(LETTER);
    expect(mock).toHaveBeenCalledTimes(2);
    expect(messagesOf(1)[2].content).toContain("deadline");
    expect(messagesOf(1)[2].content).not.toContain("sender");
    expect(result).toMatchObject({
      status: "need_review",
      data: { sender: null, deadline: "2027-01-31" },
      reasons: [{ field: "sender" }],
    });
  });

  it("attributes a failure with no data to no specific field", async () => {
    mock.mockResolvedValue(noOutput());
    const result = await extractLetter(LETTER);
    expect(result).toMatchObject({
      status: "need_review",
      data: null,
      reasons: [{ field: null, message: expect.any(String) }],
    });
  });
});
