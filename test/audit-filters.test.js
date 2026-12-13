// The filters on the Audit tab (src/audit-filters.js): by disposition, and by month from the demo's date.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PERIODS, periodOf, outcomeOptions, filterAuditRows } from '../src/audit-filters.js';

const TODAY = '2026-11-20';
const row = (outcome, date) => ({ outcome, date });
const ROWS = Object.freeze([
  row('promised', '2026-11-18'), row('call_later', '2026-11-19'), row('paid', '2026-10-28'),
  row('dispute', '2026-10-30'), row('promised', '2026-11-17'), row('unclear', null),
]);

test('the date filter has All dates, This month and Last month', () => {
  assert.deepEqual(PERIODS.map((p) => [p.id, p.label]), [['all', 'All dates'], ['this', 'This month'], ['last', 'Last month']]);
});

test('periodOf puts a call in this month, last month, earlier, or unknown when it has no date', () => {
  assert.equal(periodOf('2026-11-01', TODAY), 'this');
  assert.equal(periodOf('2026-10-31', TODAY), 'last');
  assert.equal(periodOf('2026-09-30', TODAY), 'earlier');
  assert.equal(periodOf(null, TODAY), 'unknown');
  assert.equal(periodOf('2025-12-31', '2026-01-05'), 'last'); // January's last month is December of the year before
});

test('outcomeOptions gives All, then each disposition that a call has, with its count', () => {
  assert.deepEqual(outcomeOptions(ROWS).map((o) => [o.id, o.label, o.count]), [
    ['all', 'All', 6], ['promised', 'Promised', 2], ['paid', 'Says paid', 1], ['dispute', 'Dispute', 1],
    ['call_later', 'Call later', 1], ['unclear', 'Unclear', 1],
  ]);
});

test('filterAuditRows keeps the calls that pass both filters', () => {
  assert.equal(filterAuditRows(ROWS, { outcome: 'all', period: 'all' }, TODAY).length, 6);
  assert.deepEqual(filterAuditRows(ROWS, { outcome: 'all', period: 'last' }, TODAY).map((r) => r.outcome), ['paid', 'dispute']);
  assert.deepEqual(filterAuditRows(ROWS, { outcome: 'promised', period: 'this' }, TODAY).map((r) => r.date), ['2026-11-18', '2026-11-17']);
  assert.deepEqual(filterAuditRows(ROWS, { outcome: 'dispute', period: 'this' }, TODAY), []);
});

test('filterAuditRows does not change its argument', () => {
  assert.doesNotThrow(() => filterAuditRows(ROWS, { outcome: 'paid', period: 'last' }, TODAY));
  assert.equal(ROWS.length, 6);
});
