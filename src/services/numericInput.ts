/**
 * Utilities for direct mobile numeric keyboard input (sets: weight & reps)
 * avoiding leading-zero glitches ("065") and supporting German comma decimals.
 */

export function sanitizeNumericDraft(raw: string, allowDecimal: boolean): string {
  const cleaned = raw.replace(/\s+/g, '');
  if (cleaned === '') return '';

  if (!allowDecimal) {
    const digits = cleaned.replace(/\D+/g, '');
    if (digits === '') return '';
    return digits.replace(/^0+(?=\d)/, '');
  }

  let result = '';
  let hasDecimal = false;
  for (const ch of cleaned) {
    if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if ((ch === '.' || ch === ',') && !hasDecimal) {
      result += ch;
      hasDecimal = true;
    }
  }

  if (result === '') return '';
  return result.replace(/^0+(?=\d)/, '');
}

export function parseNumericInputDraft(
  raw: string,
  options: {
    allowDecimal: boolean;
    min: number;
    max?: number;
    fallback: number;
  }
): number {
  const normalized = raw.trim().replace(',', '.');
  if (normalized === '' || normalized === '.' || normalized === '-') {
    return options.fallback;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return options.fallback;
  }

  const max = options.max ?? Number.POSITIVE_INFINITY;
  const clamped = Math.min(max, Math.max(options.min, parsed));
  if (!options.allowDecimal) {
    return Math.round(clamped);
  }
  return Math.round(clamped * 100) / 100;
}
