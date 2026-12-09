// Tests for src/stats.js: the numbers on the Bills tab. The fixtures are built here from the Round 3 data
// shapes; nothing comes from the seed data.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { billStats } from '../src/stats.js';

const TODAY = '2026-11-20';
const DAY_45 = '2026-11-26'; // for a bill of 12 October
const DAY_46 = '2026-11-27';

// A bill as it was before Round 3: none of the new fields.
const billOf = (over = {}) => ({
  id: 'b-1', contactId: 'c-1', amount: 10000, billDate: '2026-10-12', promisedDate: null,
  paid: false, disputed: false, language: null, calls: [], ...over,
});
const paidBill = (paidDate, over = {}) => billOf({ paid: true, paidDate, paidSource: 'owner', ...over });
const promise = (date, madeOn = '2026-11-01') => ({ date, madeOn });
const withPromises = (dates, over = {}) => billOf({
  promisedDate: dates[dates.length - 1], promises: dates.map((date) => promise(date)), ...over,
});

const EMPTY = {
  bills: 0, unpaid: 0, outstanding: 0, paid: 0, avgDaysToPay: null,
  promisesMade: 0, promisesKept: 0, promisesMissed: 0, promisesOpen: 0,
  pastLegal: 0, calls: 0, autoCalls: 0,
};

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

test('billStats returns zeros and no average for an empty list', () => {
  assert.deepEqual(billStats([], TODAY), EMPTY);
});

test('billStats reads bills that have none of the new fields', () => {
  const promisedAndMissed = billOf({ amount: 25000, billDate: '2026-10-20', promisedDate: '2026-11-15' });
  const pastTheLimit = billOf({ id: 'b-2', amount: 18000, billDate: '2026-09-15' });

  const stats = billStats([promisedAndMissed, pastTheLimit], TODAY);

  assert.deepEqual(stats, {
    ...EMPTY, bills: 2, unpaid: 2, outstanding: 43000, promisesMade: 1, promisesMissed: 1, pastLegal: 1,
  });
});

test('billStats adds up only the unpaid amounts, a disputed bill included', () => {
  const bills = [
    billOf({ amount: 40000 }),
    billOf({ id: 'b-2', amount: 25000, disputed: true }),
    paidBill('2026-11-01', { id: 'b-3', amount: 18000 }),
  ];

  const stats = billStats(bills, TODAY);

  assert.equal(stats.bills, 3);
  assert.equal(stats.unpaid, 2);
  assert.equal(stats.paid, 1);
  assert.equal(stats.outstanding, 65000);
});

test('billStats counts a bill with no usable amount as nothing outstanding', () => {
  const stats = billStats([billOf({ amount: undefined }), billOf({ id: 'b-2', amount: 500 })], TODAY);

  assert.equal(stats.outstanding, 500);
});

// --- Days from bill to payment --------------------------------------------------------------------

test('billStats averages the days from bill to payment, to one decimal', () => {
  const bills = [
    paidBill('2026-10-22'), // 10 days after 12 October
    paidBill('2026-10-23', { id: 'b-2' }), // 11 days
    paidBill('2026-10-23', { id: 'b-3' }), // 11 days
    billOf({ id: 'b-4' }),
  ];

  const stats = billStats(bills, TODAY);

  assert.equal(stats.avgDaysToPay, 10.7);
});

test('billStats leaves a paid bill with no paid date out of the average', () => {
  const bills = [paidBill('2026-10-22'), billOf({ id: 'b-2', paid: true })];

  const stats = billStats(bills, TODAY);

  assert.equal(stats.paid, 2);
  assert.equal(stats.avgDaysToPay, 10);
});

test('billStats gives no average when no paid bill has a paid date', () => {
  assert.equal(billStats([billOf(), billOf({ id: 'b-2', paid: true })], TODAY).avgDaysToPay, null);
  assert.equal(billStats([billOf({ id: 'b-3', paid: true, paidDate: null })], TODAY).avgDaysToPay, null);
});

// --- Promises -------------------------------------------------------------------------------------

// [what it shows, bill, expected { kept, missed, open }]
const PROMISE_CASES = [
  ['kept when the bill was paid on the promised day', withPromises(['2026-11-10'], { paid: true, paidDate: '2026-11-10' }), [1, 0, 0]],
  ['kept when the bill was paid before the promised day', withPromises(['2026-11-10'], { paid: true, paidDate: '2026-11-09' }), [1, 0, 0]],
  ['kept when the bill was paid before a promised day still ahead', withPromises(['2026-11-30'], { paid: true, paidDate: '2026-11-18' }), [1, 0, 0]],
  ['missed when the bill was paid a day late', withPromises(['2026-11-10'], { paid: true, paidDate: '2026-11-11' }), [0, 1, 0]],
  ['missed when the promised day was yesterday and the bill is unpaid', withPromises(['2026-11-19']), [0, 1, 0]],
  ['open when the promised day is today: the day itself is not late', withPromises([TODAY]), [0, 0, 1]],
  ['open when the promised day is ahead', withPromises(['2026-11-30']), [0, 0, 1]],
  ['missed when the bill is paid with no paid date and the day has passed', withPromises(['2026-11-10'], { paid: true }), [0, 1, 0]],
  ['open when the bill is paid with no paid date and the day is ahead', withPromises(['2026-11-30'], { paid: true }), [0, 0, 1]],
  ['counted one by one when a buyer promised twice', withPromises(['2026-11-05', '2026-11-18'], { paid: true, paidDate: '2026-11-17' }), [1, 1, 0]],
  ['counted one by one when both days are still ahead', withPromises(['2026-11-25', '2026-11-30']), [0, 0, 2]],
];

for (const [name, bill, [kept, missed, open]] of PROMISE_CASES) {
  test(`billStats counts a promise as ${name}`, () => {
    const stats = billStats([bill], TODAY);

    assert.deepEqual(
      [stats.promisesKept, stats.promisesMissed, stats.promisesOpen, stats.promisesMade],
      [kept, missed, open, kept + missed + open],
    );
  });
}

test('billStats counts the promise of an older bill, held only in promisedDate, once', () => {
  const olderShape = billOf({ promisedDate: '2026-11-15' });
  const listed = billOf({ id: 'b-2', promisedDate: '2026-11-30', promises: [promise('2026-11-30', TODAY)] });
  const emptyList = billOf({ id: 'b-3', promisedDate: '2026-11-30', promises: [] });

  assert.equal(billStats([olderShape], TODAY).promisesMade, 1);
  assert.equal(billStats([listed], TODAY).promisesMade, 1);
  assert.equal(billStats([emptyList], TODAY).promisesMade, 1);
});

test('billStats splits every promise into kept, missed or open', () => {
  const bills = PROMISE_CASES.map(([, bill], n) => ({ ...bill, id: `b-${n}` }));

  const stats = billStats(bills, TODAY);

  assert.equal(stats.promisesMade, 13);
  assert.equal(stats.promisesKept + stats.promisesMissed + stats.promisesOpen, stats.promisesMade);
});

// --- Past the legal limit -------------------------------------------------------------------------

test('billStats counts a bill as past the limit from the 46th day, not the 45th', () => {
  const bills = [billOf()];

  assert.equal(billStats(bills, DAY_45).pastLegal, 0);
  assert.equal(billStats(bills, DAY_46).pastLegal, 1);
});

test('billStats counts only unpaid bills as past the limit, a disputed one included', () => {
  const bills = [
    billOf({ billDate: '2026-09-15' }),
    billOf({ id: 'b-2', billDate: '2026-09-15', disputed: true }),
    paidBill('2026-11-18', { id: 'b-3', billDate: '2026-09-15' }),
    billOf({ id: 'b-4', billDate: '2026-11-10' }),
  ];

  const stats = billStats(bills, TODAY);

  assert.equal(stats.pastLegal, 2);
});

// --- Calls ----------------------------------------------------------------------------------------

test('billStats counts every call record and the automatic ones', () => {
  const { calls, ...noCallsField } = billOf({ id: 'b-3' });
  const bills = [
    billOf({ calls: [{ time: '20 Nov, 3:42 pm', turns: [], summary: {} }, { date: '2026-11-21', auto: true }] }),
    billOf({ id: 'b-2', calls: [{ date: '2026-11-22', auto: true }, { date: '2026-11-23', auto: false }] }),
    noCallsField,
  ];

  const stats = billStats(bills, '2026-11-24');

  assert.equal(stats.calls, 4);
  assert.equal(stats.autoCalls, 2);
  assert.deepEqual(calls, []);
});

// --- Edges ----------------------------------------------------------------------------------------

test('billStats does not change the bills it is given', () => {
  const bills = deepFreeze([
    withPromises(['2026-11-05', '2026-11-18'], { paid: true, paidDate: '2026-11-17', calls: [{ date: '2026-11-17', auto: true }] }),
    billOf({ id: 'b-2' }),
  ]);

  assert.doesNotThrow(() => billStats(bills, TODAY));
});

test('billStats throws a clear error for input that is not a list of bills and a date', () => {
  assert.throws(() => billStats(undefined, TODAY), { name: 'TypeError', message: /bills/ });
  assert.throws(() => billStats({}, TODAY), { name: 'TypeError', message: /bills/ });
  assert.throws(() => billStats([null], TODAY), { name: 'TypeError', message: /bill/ });
  for (const today of ['20 Nov', '2026-02-30', undefined]) {
    assert.throws(() => billStats([], today), { name: 'TypeError', message: /today/ });
  }
});
