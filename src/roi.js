// The ROI meter on the Bills tab: the rupees chasing brought back, how much faster than the national average the bills
// were paid, and the interest that saves at a rate the owner types. The rate is never invented: with none typed, there
// is no interest figure. Pure: no clock, no network, and no change to any argument.
import { daysBetween } from './parse.js';

// Invoices take 73 days on average to be paid in India (a 2026 Recordent report, quoted in docs/round1.md).
export const NATIONAL_AVERAGE_DAYS = 73;
const MAX_RATE_PERCENT = 100;
const DAYS_IN_YEAR = 365;
const ONE_DECIMAL = 10;
const RATE_TEXT = /^\d+(\.\d{1,2})?$/; // at most two decimals, so no rate is ever stored or shown as 1e-7

const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);
const toOneDecimal = (n) => Math.round(n * ONE_DECIMAL) / ONE_DECIMAL;
export const isRatePercent = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= MAX_RATE_PERCENT;

/**
 * Reads what the owner typed for the yearly rate. An empty box means "remove the rate".
 * @param {unknown} text for example "18" or "18.5%"
 * @returns {{ ok: true, value: number|null } | { ok: false }}
 */
export function parseRatePercent(text) {
  if (typeof text !== 'string') return { ok: false };
  const plain = text.trim().replace(/%$/, '').trim();
  if (plain === '') return { ok: true, value: null };
  const value = RATE_TEXT.test(plain) ? Number(plain) : Number.NaN;
  return isRatePercent(value) ? { ok: true, value } : { ok: false };
}

// A bill counts only when it is paid, has a paid day, and that day is not before the bill date.
function paidAfterBill(bills) {
  return bills
    .filter((bill) => bill.paid && bill.paidDate && Number.isFinite(bill.amount))
    .map((bill) => ({ amount: bill.amount, days: daysBetween(bill.billDate, bill.paidDate) }))
    .filter(({ days }) => Number.isFinite(days) && days >= 0);
}

// Simple interest on the days a bill was paid before (or after) the national average, summed and shown to the rupee.
function netInterestSaved(paid, ratePercent) {
  const saved = sum(paid.map(({ amount, days }) => (amount * (ratePercent / 100) * (NATIONAL_AVERAGE_DAYS - days)) / DAYS_IN_YEAR));
  return Math.round(saved) || 0; // no negative zero
}

/**
 * @param {object[]} bills
 * @param {number|null} [borrowRatePercent] the owner's own yearly borrowing rate, 0 to 100, or null for none
 * @returns {{ paidBills: number, recovered: number, avgDaysToPay: number|null, daysSaved: number|null, interestSaved: number|null }}
 */
export function roiStats(bills, borrowRatePercent = null) {
  if (!Array.isArray(bills)) throw new TypeError('bills must be a list of bills');
  if (bills.some((bill) => !bill || typeof bill !== 'object')) throw new TypeError('each bill must be an object');
  const paid = paidAfterBill(bills);
  if (paid.length === 0) return { paidBills: 0, recovered: 0, avgDaysToPay: null, daysSaved: null, interestSaved: null };
  const meanDays = sum(paid.map(({ days }) => days)) / paid.length;
  return {
    paidBills: paid.length,
    recovered: sum(paid.map(({ amount }) => amount)),
    avgDaysToPay: toOneDecimal(meanDays),
    daysSaved: toOneDecimal(NATIONAL_AVERAGE_DAYS - meanDays),
    interestSaved: isRatePercent(borrowRatePercent) ? netInterestSaved(paid, borrowRatePercent) : null,
  };
}
