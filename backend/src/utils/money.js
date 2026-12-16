/**
 * Exact monetary arithmetic using integer paise (BigInt).
 * Never uses IEEE-754 floating point for currency calculations.
 */

const DECIMAL_RE = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;
const MAX_ABS_PAISE = 9999999999999999n; // NUMERIC(16,2) max: 99,999,999,999,999.99

function parseMoneyToPaise(input, options = {}) {
  const { allowNegative = false, allowZero = true, fieldName = 'amount' } = options;

  if (typeof input === 'number') {
    throw new Error(`${fieldName} must be provided as a decimal string, not a floating-point number`);
  }

  const raw = String(input ?? '').trim();
  const match = DECIMAL_RE.exec(raw);
  if (!match) {
    throw new Error(`${fieldName} must be a valid decimal amount with up to 2 decimal places`);
  }

  const negative = Boolean(match[1]);
  const wholePart = match[2];
  const fracPart = (match[3] || '').padEnd(2, '0');
  const absPaise = BigInt(wholePart) * 100n + BigInt(fracPart);
  if (absPaise > MAX_ABS_PAISE) {
    throw new Error(`${fieldName} exceeds maximum supported amount (NUMERIC(16,2))`);
  }

  const paise = negative ? -absPaise : absPaise;
  if (!allowNegative && paise < 0n) {
    throw new Error(`${fieldName} cannot be negative`);
  }
  if (!allowZero && paise === 0n) {
    throw new Error(`${fieldName} must be greater than zero`);
  }
  return paise;
}

function paiseToDecimalString(paise) {
  if (typeof paise !== 'bigint') {
    throw new Error('paise value must be a BigInt');
  }
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${frac}`;
}

function normalizeMoneyString(input, options = {}) {
  return paiseToDecimalString(parseMoneyToPaise(input, options));
}

function sumMoneyStrings(values) {
  let total = 0n;
  for (const val of values) {
    total += parseMoneyToPaise(val, { allowNegative: true, allowZero: true });
  }
  return paiseToDecimalString(total);
}

function compareMoneyStrings(a, b) {
  const pa = parseMoneyToPaise(a, { allowNegative: true, allowZero: true });
  const pb = parseMoneyToPaise(b, { allowNegative: true, allowZero: true });
  if (pa < pb) return -1;
  if (pa > pb) return 1;
  return 0;
}

function parsePercentToBasisTenThousand(input, fieldName = 'sharePercent') {
  if (typeof input === 'number') {
    throw new Error(`${fieldName} must be provided as a decimal string`);
  }
  const raw = String(input ?? '').trim();
  const match = /^(\d+)(?:\.(\d{1,4}))?$/.exec(raw);
  if (!match) {
    throw new Error(`${fieldName} must be a non-negative decimal with up to 4 decimal places`);
  }
  const whole = BigInt(match[1]);
  const frac = BigInt((match[2] || '').padEnd(4, '0'));
  const scaled = whole * 10000n + frac;
  if (scaled <= 0n || scaled > 1000000n) {
    throw new Error(`${fieldName} must be greater than 0 and at most 100.0000`);
  }
  return scaled;
}

function formatScaledPercent(scaled) {
  const whole = scaled / 10000n;
  const frac = (scaled % 10000n).toString().padStart(4, '0');
  return `${whole.toString()}.${frac}`;
}

module.exports = {
  parseMoneyToPaise,
  paiseToDecimalString,
  normalizeMoneyString,
  sumMoneyStrings,
  compareMoneyStrings,
  parsePercentToBasisTenThousand,
  formatScaledPercent
};
