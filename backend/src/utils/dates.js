/**
 * Date-only calendar helpers anchored to Asia/Kolkata (YYYY-MM-DD).
 * Uses UTC midnights internally so local host DST/offsets never shift dates.
 */

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86400000;

function parseIsoDateToUtcMs(dateStr) {
  const raw = String(dateStr ?? '').trim();
  const match = ISO_DATE_RE.exec(raw);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utcMs;
}

function isValidIsoDate(dateStr) {
  return parseIsoDateToUtcMs(dateStr) !== null;
}

function todayInKolkata(referenceDate = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(referenceDate);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function diffDaysIso(startDateStr, endDateStr) {
  const startMs = parseIsoDateToUtcMs(startDateStr);
  const endMs = parseIsoDateToUtcMs(endDateStr);
  if (startMs === null || endMs === null) {
    throw new Error('Invalid ISO date string (expected YYYY-MM-DD)');
  }
  return Math.round((endMs - startMs) / MS_PER_DAY);
}

function addDaysIso(dateStr, days) {
  const baseMs = parseIsoDateToUtcMs(dateStr);
  if (baseMs === null) {
    throw new Error('Invalid ISO date string (expected YYYY-MM-DD)');
  }
  const d = new Date(baseMs + Number(days) * MS_PER_DAY);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Computes operational deadline status (NOT a legal compliance determination).
 */
function computeOperationalDeadlineStatus({
  dueDate,
  metDate = null,
  isStayed = false,
  today = todayInKolkata(),
  approachingDays = 14,
  dueSoonDays = 3
}) {
  if (metDate) {
    return { status: 'MET', daysRemaining: diffDaysIso(today, dueDate) };
  }
  if (isStayed) {
    return { status: 'STAYED', daysRemaining: diffDaysIso(today, dueDate) };
  }
  const daysRemaining = diffDaysIso(today, dueDate);
  if (daysRemaining < 0) return { status: 'OVERDUE', daysRemaining };
  if (daysRemaining <= dueSoonDays) return { status: 'DUE_SOON', daysRemaining };
  if (daysRemaining <= approachingDays) return { status: 'APPROACHING', daysRemaining };
  return { status: 'ON_TRACK', daysRemaining };
}

module.exports = {
  isValidIsoDate,
  parseIsoDateToUtcMs,
  todayInKolkata,
  diffDaysIso,
  addDaysIso,
  computeOperationalDeadlineStatus
};
