# Brief Analyzer

Paste a German letter, invoice, or formal notice and get its key details extracted, checked against the original text, and ready to review.

Try it live at [briefanalyzer.vercel.app](https://briefanalyzer.vercel.app).

![Brief Analyzer preview](docs/preview.png)

## Features

- **Structured extraction** — sender, sender address/phone/email, letter date, deadline, amount, reference number, summary, and required action.
- **Source verification** — every extracted value is checked against the original letter; values without a supporting source are flagged for manual review, and rejected values can be edited inline.
- **Review workflow** — verified, "check manually", and "needs review" states with reasons for each flagged field.
- **PDF upload** — upload a text-based PDF (up to 20 MB / 20 pages); the text is extracted in the browser with `pdfjs-dist` and submitted like pasted text. Scanned PDFs are detected and rejected with a clear message.
- **Photo OCR** — upload a JPEG or PNG photo (up to 20 MB); Tesseract.js reads the German text locally in the browser. Unclear photos are rejected with tips, and fields whose source contains low-confidence OCR words are flagged for review.
- **Privacy-conscious input** — PDFs and photos are processed locally in the browser, and IBANs are redacted before the letter text is sent to the model.
- **Clear error handling** — distinct messages for offline/connection problems, timeouts, rate limits (with human-readable wait times), and server errors.
- **Rate limiting** — per-IP and global daily limits backed by Upstash Redis.
- **Dev mock mode** — paste text containing `[MOCK]` in development to render a representative result without calling Gemini.

## Tech stack

- [Next.js 16](https://nextjs.org/) (App Router, Turbopack)
- [React 19](https://react.dev/) and TypeScript
- [Tailwind CSS 4](https://tailwindcss.com/)
- [Vercel AI SDK](https://ai-sdk.dev/) with Google Gemini
- [Upstash Redis](https://upstash.com/) for rate limiting
- [Zod](https://zod.dev/) for schema validation
- [pdf.js](https://mozilla.github.io/pdf.js/) for in-browser PDF text extraction
- [Tesseract.js](https://tesseract.projectnaptha.com/) for in-browser photo OCR (self-hosted worker, WASM core, and German traineddata)
- [Vitest](https://vitest.dev/) for tests

## Getting started

Requires Node.js 24 (or a compatible Node 20.9+ release) and npm.

```bash
npm install
```

Create `.env.local` in the project root:

```bash
GEMINI_API_KEY=your-google-gemini-api-key
UPSTASH_REDIS_REST_URL=https://your-redis.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-upstash-token
```

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Generate Next.js route types and type-check with `tsc` |
| `npm test` | Run the Vitest suite |

## API

`POST /api/extract-letter`

Request body:

```json
{ "letterText": "The letter text to analyze" }
```

- `letterText` is required and must be between 1 and 20,000 characters.
- Returns a `LetterResult` on success (`200`).
- Error responses use `{ "error": { "code": "...", "message": "..." } }`:
  - `400` invalid JSON or validation failure
  - `429` rate limit reached (`Retry-After` header in seconds)
  - `500` extraction failed
  - `503` extraction service unreachable
  - `504` extraction timed out

In development, a letter containing `[MOCK]` returns a hardcoded result.

## Project structure

```text
app/
  page.tsx                       Landing page and request state handling
  api/extract-letter/route.ts    Extraction endpoint
components/                      UI components (form, results, errors, envelope)
lib/
  gemini.ts                      Gemini extraction + retry logic
  grounding.ts                   Source verification
  normalize.ts                   Value normalization
  redact.ts                      IBAN redaction
  rate-limit.ts                  Upstash rate limiters
  mock-result.ts                 Dev mock result
  pdf.ts                         In-browser PDF text extraction
  ocr.ts                         In-browser photo OCR (Tesseract.js)
  ocr-review.ts                  Low-confidence OCR word review flags
scripts/
  sync-tesseract-assets.mjs      Copies Tesseract worker/core into public/tesseract on install
public/
  tesseract/                     Generated Tesseract worker + WASM core (gitignored)
  tessdata/deu.traineddata.gz    Self-hosted German language data
test-data/                       Sample letter PDFs
docs/preview.png                 README preview image
.github/workflows/ci.yml         CI workflow (lint, typecheck, test, build)
```

## Testing & CI

```bash
npm test
```

Pull requests and pushes to `main` run the GitHub Actions workflow in `.github/workflows/ci.yml`, which installs dependencies, runs lint, typecheck, and tests, and verifies the production build.
