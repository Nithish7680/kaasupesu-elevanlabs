// The Dashboard tab (src/dashboard.js): the owner's numbers, the bills by group and by age, the promises due and the
// top dues, all from the state the screen already holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ownerDashboard, AGE_BUCKETS } from '../src/dashboard.js';
import { BILLS, CONTACTS, TODAY } from '../src/lines.js';
import { addSampleData } from '../src/sample.js';

const SEED = Object.freeze({
  today: TODAY, bills: BILLS, contacts: CONTACTS, settings: Object.freeze({ upiId: '', borrowRatePercent: null }),
});

test('on the seed, the dashboard shows ₹43,000 outstanding, ₹18,000 past 45 days and one follow-up due', () => {
  assert.deepEqual(ownerDashboard(SEED).kpis, {
    outstanding: 43000, pastLimit: 18000, recovered: 0, avgDaysToPay: null, promisesKept: 0, promisesMade: 1, followUpsDue: 1,
  });
});

test('the groups and the age buckets count the bills and add up their amounts', () => {
  const { groups, aging } = ownerDashboard(SEED);
  assert.deepEqual(groups.map((g) => [g.id, g.count, g.amount]), [
    ['active', 0, 0], ['unpaid', 2, 43000], ['callback', 0, 0], ['paused', 0, 0], ['paid', 0, 0],
  ]);
  assert.deepEqual(aging.map((a) => [a.id, a.count, a.amount, a.pastLimit]), [
    ['0-30', 0, 0, false], ['31-45', 1, 25000, false], ['46-60', 0, 0, true], ['61+', 1, 18000, true],
  ]);
  assert.deepEqual(AGE_BUCKETS.map((b) => b.label), ['0–30 days', '31–45 days', '46–60 days', 'Over 60 days']);
});

test('with the sample bills, promises due come soonest first, and top dues come largest first', () => {
  const { promisesDue, topDues } = ownerDashboard({ ...SEED, ...addSampleData(SEED) });
  assert.deepEqual(promisesDue.map((p) => [p.name, p.date, p.amount]), [['Sunita', '2026-11-25', 31000], ['Karthik', '2026-11-30', 26500]]);
  assert.deepEqual(topDues.map((t) => [t.name, t.due]), [
    ['Meena', 48000], ['Sunita', 31000], ['Karthik', 26500], ['Priya', 25000], ['Lakshmanan', 22400],
  ]);
});

test('ownerDashboard does not change its argument', () => {
  const state = Object.freeze({ ...SEED, bills: Object.freeze([...BILLS]), contacts: Object.freeze([...CONTACTS]) });
  assert.doesNotThrow(() => ownerDashboard(state));
});
