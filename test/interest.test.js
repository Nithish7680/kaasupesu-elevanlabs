// Tests for the MSME interest estimate (src/interest.js). Every expected figure is worked out by hand in the
// comment beside it, never copied from the module's own output.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BANK_RATES, INTEREST_MULTIPLE, interestStart, interestDue } from '../src/interest.js';

// A flat Bank Rate of 4% a year: three times it is 12% a year, which is exactly 1% a month.
const FLAT_4 = Object.freeze([Object.freeze({ from: '2025-01-01', rate: 4 })]);

test('the RBI Bank Rate history is frozen, sorted and covers 1 January 2025 until today', () => {
  assert.deepEqual(BANK_RATES, [
    { from: '2023-02-08', rate: 6.75 },
    { from: '2025-02-07', rate: 6.5 },
    { from: '2025-04-09', rate: 6.25 },
    { from: '2025-06-06', rate: 5.75 },
    { from: '2025-12-05', rate: 5.5 },
    { from: '2026-10-07', rate: 5.75 },
    { from: '2026-12-04', rate: 6.25 },
  ]);
  assert.ok(Object.isFrozen(BANK_RATES));
  assert.ok(BANK_RATES.every((entry) => Object.isFrozen(entry)));
  assert.ok(BANK_RATES[0].from <= '2025-01-01');
  assert.deepEqual([...BANK_RATES].map((r) => r.from).sort(), BANK_RATES.map((r) => r.from));
  assert.equal(INTEREST_MULTIPLE, 3);
});

test('interest starts the day after 45 days from the bill date', () => {
  // 15 Sep + 15 days = 30 Sep, + 31 days = 31 Oct: 46 days.
  assert.equal(interestStart('2026-09-15'), '2026-10-31');
  // 20 Oct + 11 days = 31 Oct, + 35 days = 5 Dec: 46 days.
  assert.equal(interestStart('2026-10-20'), '2026-12-05');
});

test("John's ₹18,000 bill from 15 September earns 21 days of interest by 20 November", () => {
  const due = interestDue({ amount: 18000, billDate: '2026-09-15', today: '2026-11-20' });
  // 31 Oct to 20 Nov, both counted: 21 days, no full month. Bank Rate on 31 Oct: 5.75, so 17.25% a year.
  // 18000 x 0.1725 x 21 / 365 = 65205 / 365 = 178.6438... -> 178.64
  assert.deepEqual(due, {
    applies: true, from: '2026-10-31', days: 21, yearlyRatePercent: 17.25, interest: 178.64, total: 18178.64,
  });
});

test("Priya's ₹25,000 bill from 20 October earns no interest on 20 November (31 days old)", () => {
  const due = interestDue({ amount: 25000, billDate: '2026-10-20', today: '2026-11-20' });
  assert.deepEqual(due, {
    applies: false, from: '2026-12-05', days: 0, yearlyRatePercent: 17.25, interest: 0, total: 25000,
  });
});

test('no interest on day 45, one day of interest on day 46', () => {
  const day45 = interestDue({ amount: 18000, billDate: '2026-09-15', today: '2026-10-30' });
  assert.equal(day45.applies, false);
  assert.equal(day45.interest, 0);
  assert.equal(day45.days, 0);
  assert.equal(day45.total, 18000);

  const day46 = interestDue({ amount: 18000, billDate: '2026-09-15', today: '2026-10-31' });
  // 18000 x 0.1725 / 365 = 3105 / 365 = 8.5068... -> 8.51
  assert.deepEqual(day46, {
    applies: true, from: '2026-10-31', days: 1, yearlyRatePercent: 17.25, interest: 8.51, total: 18008.51,
  });
});

test('both sides of the first monthly rest', () => {
  const at = (today) => interestDue({ amount: 18000, billDate: '2026-09-15', today, rates: FLAT_4 });
  // 31 Oct to 28 Nov: 29 days, no full month. 18000 x 0.12 x 29 / 365 = 62640 / 365 = 171.616... -> 171.62
  assert.deepEqual(at('2026-11-28'), {
    applies: true, from: '2026-10-31', days: 29, yearlyRatePercent: 12, interest: 171.62, total: 18171.62,
  });
  // 31 Oct to 29 Nov: the first full month ends (the rest falls on 30 Nov). 18000 x 1% = 180.00
  assert.deepEqual(at('2026-11-29'), {
    applies: true, from: '2026-10-31', days: 30, yearlyRatePercent: 12, interest: 180, total: 18180,
  });
  // One day after the rest: 18180 x 0.12 x 1 / 365 = 5.9769...; 180 + 5.9769 = 185.9769 -> 185.98
  assert.equal(at('2026-11-30').interest, 185.98);
});

test('monthly rests keep to the start day across a short February', () => {
  // Bill 16 Dec 2026: 16 Dec + 15 = 31 Dec, + 31 = 31 Jan 2027. Rests: 28 Feb (clamped), then 31 Mar, not 28 Mar.
  const at = (today) => interestDue({ amount: 100000, billDate: '2026-12-16', today, rates: FLAT_4 });
  assert.equal(interestStart('2026-12-16'), '2027-01-31');
  // To 29 Mar: one full month (101000), then 28 Feb to 29 Mar is 30 days.
  // 101000 x 0.12 x 30 / 365 = 363600 / 365 = 996.164...; 1000 + 996.164 = 1996.164 -> 1996.16
  const before = at('2027-03-29');
  assert.equal(before.days, 58);
  assert.equal(before.interest, 1996.16);
  // To 30 Mar: the second rest (31 Mar) is reached. 100000 x 1.01 x 1.01 - 100000 = 2010.00
  const after = at('2027-03-30');
  assert.equal(after.days, 59);
  assert.equal(after.interest, 2010);
});

test('compound with monthly rests over more than one full month', () => {
  // Bill 17 Dec 2025: 17 Dec + 14 = 31 Dec, + 31 = 31 Jan, + 1 = 1 Feb 2026. Today 30 Apr: three full months.
  // 100000 x 1.01^3 - 100000 = 3030.10 (simple interest would be 3000.00)
  const due = interestDue({ amount: 100000, billDate: '2025-12-17', today: '2026-04-30', rates: FLAT_4 });
  assert.equal(due.from, '2026-02-01');
  assert.equal(due.days, 89); // 28 + 31 + 30
  assert.equal(due.interest, 3030.1);
  assert.equal(due.total, 103030.1);
});

test('each month uses the Bank Rate in force on its first day', () => {
  // 4% until 14 Feb, 8% from 15 Feb. Month 1 starts 1 Feb (4%: 1% a month), month 2 starts 1 Mar (8%: 2% a month).
  const rates = [{ from: '2026-01-01', rate: 4 }, { from: '2026-02-15', rate: 8 }];
  const due = interestDue({ amount: 100000, billDate: '2025-12-17', today: '2026-03-31', rates });
  // 100000 x 1.01 = 101000; x 1.02 = 103020. Interest 3020.00. Rate today: 8 x 3 = 24.
  assert.deepEqual(due, {
    applies: true, from: '2026-02-01', days: 59, yearlyRatePercent: 24, interest: 3020, total: 103020,
  });
});

test('the days after the last full month use the rate in force on their first day', () => {
  // 4% until 9 Mar, 8% from 10 Mar. One full month (1 Feb to 28 Feb), then 1 Mar to 20 Mar: 20 days at 12%.
  const rates = [{ from: '2026-01-01', rate: 4 }, { from: '2026-03-10', rate: 8 }];
  const due = interestDue({ amount: 100000, billDate: '2025-12-17', today: '2026-03-20', rates });
  // 101000 x 0.12 x 20 / 365 = 242400 / 365 = 664.109...; 1000 + 664.109 = 1664.109 -> 1664.11
  assert.equal(due.interest, 1664.11);
  assert.equal(due.yearlyRatePercent, 24); // the figure shown is the rate in force today
});

test('the real rate list: a monthly rest before the December 2026 change', () => {
  // John on 9 Dec: 31 Oct to 29 Nov at 17.25%/12 = 1.4375%: 18000 x 1.014375 = 18258.75.
  // 30 Nov to 9 Dec: 10 days at 17.25% (the rate on 30 Nov): 18258.75 x 0.1725 x 10 / 365 = 86.2913...
  // 258.75 + 86.2913 = 345.0413 -> 345.04. Rate today (6.25 since 4 Dec): 18.75.
  const due = interestDue({ amount: 18000, billDate: '2026-09-15', today: '2026-12-09' });
  assert.deepEqual(due, {
    applies: true, from: '2026-10-31', days: 40, yearlyRatePercent: 18.75, interest: 345.04, total: 18345.04,
  });
});

test('rounds to paise only at the end', () => {
  // 1500.50 x 1.01^3 - 1500.50 = 1500.50 x 0.030301 = 45.4666505 -> 45.47.
  // Rounding each month would give 1515.51, 1530.67, 1545.98: 45.48.
  const due = interestDue({ amount: 1500.5, billDate: '2025-12-17', today: '2026-04-30', rates: FLAT_4 });
  assert.equal(due.interest, 45.47);
  assert.equal(due.total, 1545.97);
});

test('a bill dated after today earns no interest', () => {
  const due = interestDue({ amount: 5000, billDate: '2026-11-25', today: '2026-11-20' });
  assert.equal(due.applies, false);
  assert.equal(due.interest, 0);
});

test('rejects an amount that is not a positive finite number', () => {
  for (const amount of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '18000', null, undefined]) {
    assert.throws(
      () => interestDue({ amount, billDate: '2026-09-15', today: '2026-11-20' }),
      /amount/i,
      `amount ${String(amount)}`,
    );
  }
});

test('rejects a date that is not an ISO day', () => {
  for (const bad of ['2026-9-15', '15/09/2026', '2026-02-30', '2026-13-01', '', undefined, 20260915]) {
    assert.throws(() => interestDue({ amount: 18000, billDate: bad, today: '2026-11-20' }), /ISO day/, `billDate ${bad}`);
    assert.throws(() => interestDue({ amount: 18000, billDate: '2026-09-15', today: bad }), /ISO day/, `today ${bad}`);
    assert.throws(() => interestStart(bad), /ISO day/, `interestStart ${bad}`);
  }
});

test('says so when no Bank Rate is known for a day', () => {
  assert.throws(
    () => interestDue({ amount: 18000, billDate: '2022-01-01', today: '2022-06-01' }),
    /No RBI Bank Rate is known for 2022-/,
  );
});

test('does not change its arguments', () => {
  const rates = Object.freeze([Object.freeze({ from: '2025-01-01', rate: 4 })]);
  const args = Object.freeze({ amount: 18000, billDate: '2026-09-15', today: '2026-11-20', rates });
  assert.doesNotThrow(() => interestDue(args));
});

// Review finding (9 Dec): a bill older than the rate list made interestDue throw, and the Bills tab stopped drawing.
test('a bill whose interest would start before the rate list gets no figure and says the rate is not known', () => {
  const due = interestDue({ amount: 40000, billDate: '2022-03-12', today: '2026-11-20' });
  assert.equal(due.applies, false);
  assert.equal(due.rateKnown, false);
  assert.equal(due.interest, 0);
  assert.equal(due.total, 40000);
});

test('a bill inside the rate list is not marked as having an unknown rate', () => {
  assert.notEqual(interestDue({ amount: 18000, billDate: '2026-09-15', today: '2026-11-20' }).rateKnown, false);
});
