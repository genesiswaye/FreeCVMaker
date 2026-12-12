/**
 * Dates are stored as "YYYY-MM" (what <input type="month"> produces) or
 * "present". Anything else is free text, kept exactly as typed; this covers
 * browsers without a month picker and dates entered before pickers existed.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const PRESENT = 'present';
export const isMonthValue = (value) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

/** "2021-11" → "Nov 2021", "present" → "Present", free text unchanged. */
export function formatDate(value = '') {
  if (value === PRESENT) return 'Present';
  if (isMonthValue(value)) {
    const [year, month] = value.split('-');
    return `${MONTHS[Number(month) - 1]} ${year}`;
  }
  return value.trim();
}

export function dateRange(entry) {
  return [entry.start, entry.end].map(formatDate).filter(Boolean).join(' – ');
}

/**
 * Converts typed dates to the stored form where possible:
 * "Nov 2021", "November 2021", "11/2021", "2021-11" → "2021-11";
 * "Present", "Current", "Now", "Ongoing" → "present". Other text is kept.
 */
export function parseDate(text = '') {
  const value = text.trim();
  if (!value || isMonthValue(value) || value === PRESENT) return value;
  if (/^(present|current|now|ongoing|to date)$/i.test(value)) return PRESENT;

  const named = value.match(/^([a-z]{3,9})\.?,?\s+(\d{4})$/i);
  if (named) {
    const index = MONTHS.findIndex((m) => named[1].toLowerCase().startsWith(m.toLowerCase()));
    if (index >= 0) return `${named[2]}-${String(index + 1).padStart(2, '0')}`;
  }
  const numeric = value.match(/^(\d{1,2})[/.-](\d{4})$/);
  if (numeric && Number(numeric[1]) >= 1 && Number(numeric[1]) <= 12) {
    return `${numeric[2]}-${numeric[1].padStart(2, '0')}`;
  }
  return value;
}
