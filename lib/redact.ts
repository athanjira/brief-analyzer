import { getCountrySpecifications, isValidIBAN } from "ibantools";

const COUNTRY_SPECS = getCountrySpecifications();

export function redactIbans(text: string): string {
  const candidate = /\b[A-Z]{2}\d{2}/gi;
  let result = "";
  let copied = 0;
  let match: RegExpExecArray | null;

  while ((match = candidate.exec(text)) !== null) {
    const start = match.index;
    const spec = COUNTRY_SPECS[match[0].slice(0, 2).toUpperCase()];
    const expectedLength = spec?.IBANRegistry ? spec.chars : null;

    let core = "";
    let end = start;

    if (expectedLength != null) {
      let pos = start;
      while (pos < text.length && core.length < expectedLength) {
        const char = text[pos];
        if (/[A-Za-z0-9]/.test(char)) {
          core += char;
          end = pos + 1;
          pos++;
        } else if (/\s/.test(char)) {
          pos++;
        } else {
          break;
        }
      }
    }

    const valid =
      expectedLength != null &&
      core.length === expectedLength &&
      (end >= text.length || !/[A-Za-z0-9]/.test(text[end])) &&
      isValidIBAN(core.toUpperCase());

    if (!valid) {
      candidate.lastIndex = start + 1;
      continue;
    }

    result += text.slice(copied, start) + "[IBAN]";
    copied = candidate.lastIndex = end;
  }

  return result + text.slice(copied);
}
