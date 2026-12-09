export interface ParsedFormattedMetric {
  raw: string;
  prefix: string;
  numericValue: number;
  decimals: number;
  decimalSeparator: ',' | '.';
  thousandSeparator: '.' | ',' | '';
  suffix: string;
  animatable: boolean;
}

/**
 * Parses compact/localized metric strings (e.g. "679", "40,1 N", "1,99 Tr", "214.041",
 * "15K", "2026", "5 thg 11") so they can roll/count upward while preserving exact formatting.
 */
export function parseFormattedMetric(rawInput: string): ParsedFormattedMetric {
  const raw = String(rawInput ?? '').trim();
  const nonAnimatable: ParsedFormattedMetric = {
    raw,
    prefix: '',
    numericValue: 0,
    decimals: 0,
    decimalSeparator: ',',
    thousandSeparator: '',
    suffix: raw,
    animatable: false,
  };

  if (!raw) return nonAnimatable;

  // Match first numeric token: handles "40,1 N", "1.234.567", "214,041", "679", "5 thg 11", "2026"
  const match = raw.match(/^([^0-9-]*)(-?\d+(?:[.,]\d+)*)(.*)$/);
  if (!match) return nonAnimatable;

  const [, prefix, numToken, suffix] = match;

  // Distinguish thousand separators ("214.041" / "1,234,567") from decimal separators ("40,1" / "1.5")
  const dotParts = numToken.split('.');
  const commaParts = numToken.split(',');

  let numericValue = NaN;
  let decimals = 0;
  let decimalSeparator: ',' | '.' = ',';
  let thousandSeparator: '.' | ',' | '' = '';

  if (numToken.includes('.') && !numToken.includes(',')) {
    const looksLikeThousands =
      dotParts.length > 2 || (dotParts.length === 2 && dotParts[1].length === 3 && dotParts[0].length <= 3);
    if (looksLikeThousands) {
      thousandSeparator = '.';
      numericValue = Number(numToken.replace(/\./g, ''));
    } else {
      decimalSeparator = '.';
      decimals = dotParts[1]?.length ?? 0;
      numericValue = Number(numToken);
    }
  } else if (numToken.includes(',') && !numToken.includes('.')) {
    const looksLikeThousands =
      commaParts.length > 2 ||
      (commaParts.length === 2 && commaParts[1].length === 3 && commaParts[0].length <= 3 && suffix.trim() === '');
    if (looksLikeThousands) {
      thousandSeparator = ',';
      numericValue = Number(numToken.replace(/,/g, ''));
    } else {
      decimalSeparator = ',';
      decimals = commaParts[1]?.length ?? 0;
      numericValue = Number(numToken.replace(',', '.'));
    }
  } else if (numToken.includes('.') && numToken.includes(',')) {
    // Mixed separators: last separator is decimal
    const lastDot = numToken.lastIndexOf('.');
    const lastComma = numToken.lastIndexOf(',');
    if (lastComma > lastDot) {
      thousandSeparator = '.';
      decimalSeparator = ',';
      decimals = numToken.length - lastComma - 1;
      numericValue = Number(numToken.replace(/\./g, '').replace(',', '.'));
    } else {
      thousandSeparator = ',';
      decimalSeparator = '.';
      decimals = numToken.length - lastDot - 1;
      numericValue = Number(numToken.replace(/,/g, ''));
    }
  } else {
    numericValue = Number(numToken);
  }

  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    return nonAnimatable;
  }

  return {
    raw,
    prefix,
    numericValue,
    decimals,
    decimalSeparator,
    thousandSeparator,
    suffix,
    animatable: true,
  };
}

export function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function insertThousandSeparator(intPart: string, sep: '.' | ',' | ''): string {
  if (!sep || intPart.length <= 3) return intPart;
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/**
 * Formats an interpolated numeric metric at normalized progress `t` in [0, 1].
 * For 4-digit years (e.g. 2026), starts from (year - 12) so the digits roll smoothly without jarring jumps.
 */
export function interpolateFormattedMetric(
  parsed: ParsedFormattedMetric,
  progress: number
): string {
  if (!parsed.animatable) return parsed.raw;
  const clamped = Math.min(1, Math.max(0, progress));
  if (clamped >= 1) return parsed.raw;

  const eased = easeOutCubic(clamped);
  const isFourDigitYear =
    parsed.decimals === 0 &&
    parsed.thousandSeparator === '' &&
    parsed.prefix.trim() === '' &&
    parsed.suffix.trim() === '' &&
    parsed.numericValue >= 1990 &&
    parsed.numericValue <= 2100;

  const startValue = isFourDigitYear
    ? Math.max(1990, parsed.numericValue - 14)
    : 0;
  const current = startValue + (parsed.numericValue - startValue) * eased;

  let formattedNum: string;
  if (parsed.decimals > 0) {
    const fixed = current.toFixed(parsed.decimals);
    const [intPart, decPart] = fixed.split('.');
    formattedNum = `${insertThousandSeparator(intPart, parsed.thousandSeparator)}${parsed.decimalSeparator}${decPart}`;
  } else {
    const rounded = Math.round(current);
    formattedNum = insertThousandSeparator(String(rounded), parsed.thousandSeparator);
  }

  return `${parsed.prefix}${formattedNum}${parsed.suffix}`;
}
