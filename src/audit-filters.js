// The filters on the Audit tab: by disposition (the outcome of the call) and by month (this month or last month,
// counted from the demo's date). Pure: 'today' is an argument, and nothing here changes its arguments.
import { INTENT_LABELS } from './lines.js';

export const PERIODS = Object.freeze([
  Object.freeze({ id: 'all', label: 'All dates' }),
  Object.freeze({ id: 'this', label: 'This month' }),
  Object.freeze({ id: 'last', label: 'Last month' }),
]);
export const PERIOD_IDS = Object.freeze(PERIODS.map((period) => period.id));
export const OUTCOME_IDS = Object.freeze(['all', ...Object.keys(INTENT_LABELS)]);

const monthOf = (iso) => iso.slice(0, 7); // YYYY-MM

function monthBefore(iso) {
  const [year, month] = iso.split('-').map(Number);
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
}

/** 'this', 'last' or 'earlier' for a call's day; 'unknown' for a call saved with no day (Round 2 calls). */
export function periodOf(date, today) {
  if (!date) return 'unknown';
  if (monthOf(date) === monthOf(today)) return 'this';
  return monthOf(date) === monthBefore(today) ? 'last' : 'earlier';
}

/** "All", then each disposition that some call has, in the order of INTENT_LABELS, each with its count. */
export function outcomeOptions(rows) {
  const count = (id) => rows.filter((row) => row.outcome === id).length;
  const present = Object.keys(INTENT_LABELS).filter((id) => count(id) > 0);
  return [{ id: 'all', label: 'All', count: rows.length }, ...present.map((id) => ({ id, label: INTENT_LABELS[id], count: count(id) }))];
}

/** The calls that pass both filters. 'all' lets every call through. */
export function filterAuditRows(rows, { outcome = 'all', period = 'all' }, today) {
  return rows.filter((row) => (outcome === 'all' || row.outcome === outcome)
    && (period === 'all' || periodOf(row.date, today) === period));
}
