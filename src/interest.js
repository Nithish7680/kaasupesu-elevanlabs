// Interest on a late bill under the MSMED Act 2006, sections 15 and 16, as an estimate for the owner.
// Pure: no network, no clock, no change to any argument. `today` is always passed in, because the demo's date moves.
//
// The convention (ours; the Act gives the rule, not the arithmetic):
// - Section 16: compound interest with monthly rests, at three times the Bank Rate notified by the RBI, from the
//   day after the date the buyer had to pay by. Section 15: that date is at most 45 days from the day the buyer
//   accepted the goods (15 days when there is no written agreement).
// - The app holds only the bill date, so interest starts the day after LEGAL_DAYS (45) from the bill date: the
//   latest start the 45-day rule allows when the goods were accepted on the bill date, so the figure is not
//   overstated for that case. A later delivery would start it later; the 15-day rule would start it sooner.
// - The interest period runs from the start day to today, both counted: on the start day, one day has run.
// - Each full month from the start day adds that month's interest to the principal, at three times the Bank Rate in
//   force on the month's first day, divided by 12. Monthly rests keep to the start day's date (31 Oct, 30 Nov,
//   31 Dec), clamped to the end of a shorter month.
// - The days after the last full month earn simple interest at three times the Bank Rate in force on their first
//   day, by actual days over 365.
// - The figure is rounded to paise once, at the end.
// It is an estimate for the owner. The Micro and Small Enterprises Facilitation Council decides the real figure.
import { LEGAL_DAYS } from './flows.js';
import { addDays, daysBetween } from './parse.js';

export const INTEREST_MULTIPLE = 3;
const MONTHS_A_YEAR = 12;
const DAYS_A_YEAR = 365;
const PERCENT = 100;
const PAISE_A_RUPEE = 100;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

// The RBI Bank Rate, percent a year, and the day each value took effect ("with immediate effect" on the day of the
// Monetary Policy Statement). Source: the RBI's "Change in Bank Rate" circulars on rbi.org.in, checked 9 Dec 2026.
// Each circular names the one before it, so the chain shows no change was missed:
//   7 Feb 2025, RBI/2024-25/111: 6.75 -> 6.50 (it names the circular of 8 Feb 2023, which set 6.75; that start
//     day comes from this back-reference, not from the 2023 circular itself)
//   9 Apr 2025, RBI/2025-26/23: 6.50 -> 6.25        6 Jun 2025, RBI/2025-26/45: 6.25 -> 5.75
//   5 Dec 2025, RBI/2025-26/134: 5.75 -> 5.50       7 Oct 2026, RBI/2026-27/283: 5.50 -> 5.75
//   4 Dec 2026, RBI/2026-27/324: 5.75 -> 6.25
// The MPC statements of Feb, Jun and Aug 2026 kept it at 5.50. Add a row when the RBI changes the rate.
export const BANK_RATES = Object.freeze([
  Object.freeze({ from: '2023-02-08', rate: 6.75 }),
  Object.freeze({ from: '2025-02-07', rate: 6.5 }),
  Object.freeze({ from: '2025-04-09', rate: 6.25 }),
  Object.freeze({ from: '2025-06-06', rate: 5.75 }),
  Object.freeze({ from: '2025-12-05', rate: 5.5 }),
  Object.freeze({ from: '2026-10-07', rate: 5.75 }),
  Object.freeze({ from: '2026-12-04', rate: 6.25 }),
]);

const pad = (n, width = 2) => String(n).padStart(width, '0');
const toPaise = (rupees) => Math.round(rupees * PAISE_A_RUPEE) / PAISE_A_RUPEE;
const yearlyPercent = (bankRate) => toPaise(bankRate * INTEREST_MULTIPLE);
const describe = (value) => (typeof value === 'string' ? JSON.stringify(value) : String(value));

// True for a real calendar day written as YYYY-MM-DD ('2026-02-30' is false).
export function isIsoDay(value) {
  if (typeof value !== 'string' || !ISO_DAY.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function checkIsoDay(value, name) {
  if (!isIsoDay(value)) throw new Error(`${name} must be an ISO day (YYYY-MM-DD), not ${describe(value)}.`);
}

function checkAmount(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    throw new Error(`The amount must be a positive number of rupees, not ${describe(amount)}.`);
  }
}

// The day `count` months after `iso`, keeping its day of the month, clamped to the end of a shorter month.
function addMonths(iso, count) {
  const [y, m, d] = iso.split('-').map(Number);
  const index = y * MONTHS_A_YEAR + (m - 1) + count;
  const year = Math.floor(index / MONTHS_A_YEAR);
  const month = (index % MONTHS_A_YEAR) + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${pad(year, 4)}-${pad(month)}-${pad(Math.min(d, lastDay))}`;
}

function bankRateOn(day, rates) {
  const entry = rates.filter((r) => r.from <= day).reduce((best, r) => (!best || r.from > best.from ? r : best), null);
  if (!entry) throw new Error(`No RBI Bank Rate is known for ${day}: the list starts on ${rates[0]?.from ?? 'no day'}.`);
  return entry.rate;
}

// How many full months fit between `from` and `end` (end not counted).
function fullMonths(from, end) {
  let count = 0;
  while (addMonths(from, count + 1) <= end) count += 1;
  return count;
}

export function interestStart(billDate) {
  checkIsoDay(billDate, 'billDate');
  return addDays(billDate, LEGAL_DAYS + 1);
}

export function interestDue({ amount, billDate, today, rates = BANK_RATES } = {}) {
  checkAmount(amount);
  checkIsoDay(billDate, 'billDate');
  checkIsoDay(today, 'today');
  const from = interestStart(billDate);
  const yearlyRatePercent = yearlyPercent(bankRateOn(today, rates));
  const none = { applies: false, from, days: 0, yearlyRatePercent, interest: 0, total: toPaise(amount) };
  if (from < rates[0].from) return { ...none, rateKnown: false }; // an older bill gets no figure, never a guessed one
  if (today < from) return none;
  const end = addDays(today, 1); // today is counted
  const months = fullMonths(from, end);
  const afterRests = Array.from({ length: months }, (_, i) => addMonths(from, i)).reduce(
    (principal, monthStart) => principal * (1 + (bankRateOn(monthStart, rates) * INTEREST_MULTIPLE) / PERCENT / MONTHS_A_YEAR),
    amount,
  );
  const restStart = addMonths(from, months);
  const restDays = daysBetween(restStart, end);
  const restRate = (bankRateOn(restStart, rates) * INTEREST_MULTIPLE) / PERCENT;
  const grown = afterRests * (1 + (restRate * restDays) / DAYS_A_YEAR);
  const interest = toPaise(grown - amount);
  return {
    applies: true, from, days: daysBetween(from, end), yearlyRatePercent, interest, total: toPaise(amount + interest),
  };
}
