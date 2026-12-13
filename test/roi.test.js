// The ROI meter (src/roi.js): rupees recovered, days saved against the national average, and the interest saved at a
// rate the owner types. Pure: fixed bills in, fixed numbers out. The fixtures are this file's own.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { roiStats, parseRatePercent, NATIONAL_AVERAGE_DAYS } from '../src/roi.js';

const deepFreeze = (value) => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
};

// 40 days to pay: 33 days faster than the 73-day average.
const FAST = { id: 'b-fast', amount: 40000, billDate: '2026-10-01', paid: true, paidDate: '2026-11-10' };
// 91 days to pay: 18 days slower than the average.
const SLOW = { id: 'b-slow', amount: 10000, billDate: '2026-09-01', paid: true, paidDate: '2026-12-01' };
const UNPAID = { id: 'b-unpaid', amount: 99999, billDate: '2026-10-01', paid: false, paidDate: null };
const PAID_NO_DAY = { id: 'b-noday', amount: 77777, billDate: '2026-10-01', paid: true, paidDate: null };
const PAID_BEFORE_BILL = { id: 'b-bad', amount: 55555, billDate: '2026-10-10', paid: true, paidDate: '2026-10-01' };

test('the national average is the 73 days of the Round 1 text', () => {
  assert.equal(NATIONAL_AVERAGE_DAYS, 73);
});

test('no bills give an empty meter and no interest figure', () => {
  const meter = roiStats([], 18);
  assert.deepEqual(meter, { paidBills: 0, recovered: 0, avgDaysToPay: null, daysSaved: null, interestSaved: null });
});

test('recovered adds up the paid bills that have a paid day, and nothing else', () => {
  const meter = roiStats([FAST, SLOW, UNPAID, PAID_NO_DAY, PAID_BEFORE_BILL], null);
  assert.equal(meter.paidBills, 2);
  assert.equal(meter.recovered, 50000);
});

test('days saved is the national average minus the average days to pay', () => {
  const meter = roiStats([FAST, SLOW], null);
  assert.equal(meter.avgDaysToPay, 65.5);
  assert.equal(meter.daysSaved, 7.5);
});

test('days saved is negative when the bills were paid slower than the average', () => {
  assert.equal(roiStats([SLOW], null).daysSaved, -18);
});

test('interest saved is the net of each bill, at the rate the owner typed', () => {
  // 40,000 x 18% x 33/365 = 650.96, and 10,000 x 18% x -18/365 = -88.77: net 562.19, shown to the rupee.
  assert.equal(roiStats([FAST, SLOW], 18).interestSaved, 562);
});

test('with no rate there is no interest figure, never an invented one', () => {
  for (const rate of [null, undefined, 0, -5, Number.NaN, 100.5, '18']) {
    assert.equal(roiStats([FAST], rate).interestSaved, null, String(rate));
  }
});

test('a rate of 100 is the highest the meter accepts', () => {
  assert.equal(roiStats([FAST], 100).interestSaved, Math.round((40000 * 33) / 365));
});

test('roiStats does not change the bills it is given', () => {
  const bills = deepFreeze([structuredClone(FAST), structuredClone(SLOW)]);
  assert.doesNotThrow(() => roiStats(bills, 18));
});

test('roiStats refuses a list that is not a list of bills', () => {
  assert.throws(() => roiStats('bills', 18), TypeError);
  assert.throws(() => roiStats([null], 18), TypeError);
});

test('parseRatePercent reads a plain number, with or without a percent sign', () => {
  assert.deepEqual(parseRatePercent('18'), { ok: true, value: 18 });
  assert.deepEqual(parseRatePercent(' 18.5% '), { ok: true, value: 18.5 });
});

test('parseRatePercent reads an empty box as "remove the rate"', () => {
  assert.deepEqual(parseRatePercent(''), { ok: true, value: null });
  assert.deepEqual(parseRatePercent('   '), { ok: true, value: null });
});

test('parseRatePercent refuses text, zero, a negative and a rate above 100', () => {
  for (const text of ['abc', '0', '-3', '101', '18 19', '1e2', undefined]) {
    assert.equal(parseRatePercent(text).ok, false, String(text));
  }
});

test('parseRatePercent refuses more than two decimals, so no rate is stored as 1e-7', () => {
  assert.deepEqual(parseRatePercent('18.25'), { ok: true, value: 18.25 });
  for (const text of ['0.0000001', '18.555']) {
    assert.equal(parseRatePercent(text).ok, false, String(text));
  }
});
