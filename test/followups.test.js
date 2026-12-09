// Tests for src/followups.js: the guard every start of a call goes through, and when KaasuPesu calls again by
// itself. The fixtures are built here from the Round 3 data shapes; nothing comes from the seed data.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { addDays } from '../src/parse.js';
import {
  MAX_AUTO_CALLS, RETRY_DAYS, mayCall, followUpDue, dueFollowUps, nextFollowUpDate,
} from '../src/followups.js';

const TODAY = '2026-11-20';
const BILL_DATE = '2026-10-12';
const DAY_45 = '2026-11-26'; // the last day the law allows for a bill of 12 October
const DAY_46 = '2026-11-27'; // the first day past the limit
const SCAN_DAYS = 120;

// A contact, a bill and a call record as they were before Round 3: none of the new fields.
const contactOf = (over = {}) => ({ id: 'ramesh', name: 'Ramesh', business: 'Sharma Garments', language: 'hi', ...over });
const billOf = (over = {}) => ({
  id: 'b-ramesh', contactId: 'ramesh', amount: 40000, billDate: BILL_DATE, promisedDate: null,
  paid: false, disputed: false, language: null, calls: [], ...over,
});
const OLD_CALL = Object.freeze({ time: '20 Nov, 3:42 pm', turns: [], summary: {} });

const callOn = (date, outcome, over = {}) => ({
  time: `${date}, 3:42 pm`, turns: [], summary: {}, date, outcome, promisedDate: null, auto: false, ...over,
});
const autoCallOn = (date, outcome) => callOn(date, outcome, { auto: true });

// A bill promised for 15 November and never called through the app, as a seed bill is.
const priya = (over = {}) => contactOf({ id: 'priya', name: 'Priya', business: 'Kovai Stores', language: 'ta', ...over });
const missedBill = (over = {}) => billOf({
  id: 'b-priya', contactId: 'priya', amount: 25000, billDate: '2026-10-20', promisedDate: '2026-11-15', ...over,
});
// The scripted demo: the owner's call on 20 November ends with a promise.
const promisedBill = (promisedDate = '2026-11-30', over = {}) => billOf({
  promisedDate,
  promises: [{ date: promisedDate, madeOn: TODAY }],
  calls: [callOn(TODAY, 'promised', { promisedDate })],
  ...over,
});

const due = (reason, since) => ({ reason, since });

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

test('the limits are named constants with the plan\'s numbers', () => {
  assert.equal(MAX_AUTO_CALLS, 3);
  assert.equal(RETRY_DAYS, 3);
});

// --- mayCall --------------------------------------------------------------------------------------

const MAY_CALL_CASES = [
  ['allows an unpaid bill and a contact with none of the new fields', {}, {}, null],
  ['refuses a paid bill', {}, { paid: true }, 'paid'],
  ['refuses a disputed bill', {}, { disputed: true }, 'disputed'],
  ['refuses a contact the owner paused', { paused: true }, {}, 'paused'],
  ['refuses a contact who asked not to be called', { doNotCall: true }, {}, 'do_not_call'],
  ['names the paid bill first when the bill is also disputed', {}, { paid: true, disputed: true }, 'paid'],
  ['names the bill first when the contact is paused too', { paused: true }, { disputed: true }, 'disputed'],
  ['names the buyer\'s wish first when the contact is also paused', { paused: true, doNotCall: true }, {}, 'do_not_call'],
];

for (const [name, contactOver, billOver, reason] of MAY_CALL_CASES) {
  test(`mayCall ${name}`, () => {
    const result = mayCall(contactOf(contactOver), billOf(billOver));

    assert.deepEqual(result, { ok: reason === null, reason });
  });
}

test('mayCall throws a clear error when the contact or the bill is missing', () => {
  assert.throws(() => mayCall(undefined, billOf()), { name: 'TypeError', message: /contact/ });
  assert.throws(() => mayCall(contactOf(), null), { name: 'TypeError', message: /bill/ });
});

// --- followUpDue ----------------------------------------------------------------------------------

const farPromise = '2026-12-20';
const threeAutoCalls = [
  autoCallOn('2026-11-11', 'vague'), autoCallOn('2026-11-14', 'vague'), autoCallOn('2026-11-17', 'vague'),
];

// [what it shows, bill, contact, today, expected]
const DUE_CASES = [
  // The first call to a buyer is the owner's to start.
  ['is never due for a bill with no call and no promise, even past the limit',
    billOf({ billDate: '2026-09-15' }), contactOf(), TODAY, null],

  // A missed promise.
  ['is due for a missed promise, since the day after it', missedBill(), priya(), TODAY, due('missed_promise', '2026-11-16')],
  ['is not due on the promised day itself', missedBill(), priya(), '2026-11-15', null],
  ['is due on the day after the promised day', missedBill(), priya(), '2026-11-16', due('missed_promise', '2026-11-16')],
  ['still counts a promise as missed after a call on the promised day itself',
    missedBill({ calls: [callOn('2026-11-15', 'unclear')] }), priya(), '2026-11-16', due('missed_promise', '2026-11-16')],
  ['does not chase a missed promise again once a call is dated after it',
    missedBill({ calls: [autoCallOn('2026-11-16', 'vague')] }), priya(), '2026-11-17', null],
  ['treats a call record with no date as before the promise',
    missedBill({ calls: [OLD_CALL] }), priya(), TODAY, due('missed_promise', '2026-11-16')],

  // A callback the buyer asked for.
  ['is not due on the day of a "call later" call', billOf({ calls: [callOn(TODAY, 'call_later')] }), contactOf(), TODAY, null],
  ['is due for a callback the day after the call',
    billOf({ calls: [callOn(TODAY, 'call_later')] }), contactOf(), '2026-11-21', due('callback', '2026-11-21')],
  ['keeps the day the callback first became due',
    billOf({ calls: [callOn(TODAY, 'call_later')] }), contactOf(), '2026-11-24', due('callback', '2026-11-21')],
  ['is due today for a "call later" call with no date',
    billOf({ calls: [{ ...OLD_CALL, outcome: 'call_later' }] }), contactOf(), TODAY, due('callback', TODAY)],

  // A reply with no date.
  ...['vague', 'unclear', 'wrong_person'].flatMap((outcome) => [
    [`is not due two days after a "${outcome}" call`,
      billOf({ calls: [callOn(TODAY, outcome)] }), contactOf(), '2026-11-22', null],
    [`is due three days after a "${outcome}" call`,
      billOf({ calls: [callOn(TODAY, outcome)] }), contactOf(), '2026-11-23', due('no_date', '2026-11-23')],
  ]),
  ['keeps the day the retry first became due',
    billOf({ calls: [callOn(TODAY, 'vague')] }), contactOf(), '2026-11-25', due('no_date', '2026-11-23')],
  ['is due today for a "vague" call with no date',
    billOf({ calls: [{ ...OLD_CALL, outcome: 'vague' }] }), contactOf(), TODAY, due('no_date', TODAY)],
  ['is not due while a promise is open and the limit has not passed', promisedBill(), contactOf(), '2026-11-25', null],

  // The legal limit.
  ['is not due on the 45th day', promisedBill(farPromise), contactOf(), DAY_45, null],
  ['is due on the 46th day, the first day past the limit', promisedBill(farPromise), contactOf(), DAY_46, due('legal_limit', DAY_46)],
  ['keeps the first day past the limit', promisedBill(farPromise), contactOf(), '2026-12-05', due('legal_limit', DAY_46)],
  ['still calls at the limit after a call on the 45th day',
    billOf({ promisedDate: farPromise, calls: [callOn(DAY_45, 'promised', { promisedDate: farPromise })] }),
    contactOf(), DAY_46, due('legal_limit', DAY_46)],
  ['does not call for the limit again after a call on the 46th day',
    promisedBill(farPromise, { calls: [callOn(TODAY, 'promised'), autoCallOn(DAY_46, 'promised')] }),
    contactOf(), '2026-11-28', null],
  ['does not call at the limit when the bill was never called',
    billOf({ promisedDate: farPromise }), contactOf(), DAY_46, null],
  ['calls at the limit when the only call record has no date',
    billOf({ billDate: '2026-09-15', calls: [OLD_CALL] }), contactOf(), TODAY, due('legal_limit', '2026-10-31')],
  ['calls at the limit even while a promise is still open', promisedBill(), contactOf(), DAY_46, due('legal_limit', DAY_46)],

  // The order of the rules.
  ['puts a missed promise before the limit', promisedBill(), contactOf(), '2026-12-01', due('missed_promise', '2026-12-01')],
  ['puts a missed promise before a callback',
    billOf({ promisedDate: '2026-11-18', calls: [callOn('2026-11-17', 'call_later')] }),
    contactOf(), TODAY, due('missed_promise', '2026-11-19')],
  ['puts a callback before the limit',
    billOf({ calls: [callOn(DAY_45, 'call_later')] }), contactOf(), DAY_46, due('callback', DAY_46)],
  ['calls at the limit when a reply with no date is not yet due for a retry',
    billOf({ calls: [callOn(DAY_45, 'vague')] }), contactOf(), DAY_46, due('legal_limit', DAY_46)],

  // One call a day for a bill.
  ['is not due when any call record is dated today',
    billOf({ calls: [callOn(TODAY, 'vague'), { ...OLD_CALL, outcome: 'call_later' }] }), contactOf(), TODAY, null],
  ['is due again the day after that',
    billOf({ calls: [callOn(TODAY, 'vague'), { ...OLD_CALL, outcome: 'call_later' }] }),
    contactOf(), '2026-11-21', due('callback', '2026-11-21')],

  // At most three automatic calls per bill.
  ['is never due after three automatic calls', billOf({ calls: threeAutoCalls }), contactOf(), TODAY, null],
  ['does not count the owner\'s own calls towards the three',
    billOf({ calls: [...threeAutoCalls.slice(0, 2), callOn('2026-11-17', 'vague')] }),
    contactOf(), TODAY, due('no_date', TODAY)],

  // Everything mayCall refuses.
  ['is never due for a paid bill', missedBill({ paid: true }), priya(), TODAY, null],
  ['is never due for a disputed bill', missedBill({ disputed: true }), priya(), TODAY, null],
  ['is never due for a paused contact', missedBill(), priya({ paused: true }), TODAY, null],
  ['is never due for a contact who asked not to be called', missedBill(), priya({ doNotCall: true }), TODAY, null],
];

for (const [name, bill, contact, today, expected] of DUE_CASES) {
  test(`followUpDue ${name}`, () => {
    const result = followUpDue(bill, contact, today);

    assert.deepEqual(result, expected);
  });
}

test('followUpDue throws a clear error for a date that is not a real YYYY-MM-DD day', () => {
  for (const today of ['20 Nov', '2026-02-30', '', undefined, 20261120]) {
    assert.throws(() => followUpDue(missedBill(), priya(), today), { name: 'TypeError', message: /today/ });
  }
});

test('followUpDue throws a clear error when the contact or the bill is missing', () => {
  assert.throws(() => followUpDue(missedBill(), undefined, TODAY), { name: 'TypeError', message: /contact/ });
  assert.throws(() => followUpDue(null, priya(), TODAY), { name: 'TypeError', message: /bill/ });
});

test('followUpDue reads a bill with no calls field as never called', () => {
  const { calls, ...noCallsField } = missedBill();
  const { calls: unused, ...neverPromised } = billOf({ billDate: '2026-09-15' });

  assert.deepEqual(followUpDue(noCallsField, priya(), TODAY), due('missed_promise', '2026-11-16'));
  assert.equal(followUpDue(neverPromised, contactOf(), TODAY), null);
  assert.deepEqual([calls, unused], [[], []]);
});

// --- dueFollowUps ---------------------------------------------------------------------------------

test('dueFollowUps returns an empty list for no bills', () => {
  assert.deepEqual(dueFollowUps([], [], TODAY), []);
  assert.deepEqual(dueFollowUps([], [contactOf()], TODAY), []);
});

test('dueFollowUps lists every due bill with its contact, the oldest "since" first', () => {
  const john = contactOf({ id: 'john', name: 'John' });
  const meena = contactOf({ id: 'meena', name: 'Meena', paused: true });
  const contacts = [contactOf(), priya(), john, meena];
  const callback = billOf({ calls: [callOn('2026-11-18', 'call_later')] }); // since 19 November
  const missed = missedBill(); // since 16 November
  const pastLimit = billOf({ id: 'b-john', contactId: 'john', billDate: '2026-09-15', calls: [OLD_CALL] }); // 31 October
  const paused = missedBill({ id: 'b-meena', contactId: 'meena' });
  const notDue = billOf({ id: 'b-new', contactId: 'john', billDate: '2026-11-10' });

  const result = dueFollowUps([callback, missed, paused, pastLimit, notDue], contacts, TODAY);

  assert.deepEqual(result.map((d) => [d.bill.id, d.reason, d.since]), [
    ['b-john', 'legal_limit', '2026-10-31'],
    ['b-priya', 'missed_promise', '2026-11-16'],
    ['b-ramesh', 'callback', '2026-11-19'],
  ]);
  assert.equal(result[0].bill, pastLimit);
  assert.equal(result[0].contact, john);
  assert.deepEqual(Object.keys(result[0]).sort(), ['bill', 'contact', 'reason', 'since']);
});

test('dueFollowUps skips a bill whose contact is missing', () => {
  const orphan = missedBill({ id: 'b-orphan', contactId: 'nobody' });

  const result = dueFollowUps([orphan, missedBill()], [priya()], TODAY);

  assert.deepEqual(result.map((d) => d.bill.id), ['b-priya']);
});

test('dueFollowUps keeps the given order for bills due since the same day', () => {
  const second = missedBill({ id: 'b-priya-2' });

  const result = dueFollowUps([second, missedBill()], [priya()], TODAY);

  assert.deepEqual(result.map((d) => d.bill.id), ['b-priya-2', 'b-priya']);
});

test('dueFollowUps throws a clear error for input that is not two lists and a date', () => {
  assert.throws(() => dueFollowUps(null, [], TODAY), { name: 'TypeError', message: /bills/ });
  assert.throws(() => dueFollowUps([], {}, TODAY), { name: 'TypeError', message: /contacts/ });
  assert.throws(() => dueFollowUps([], [], 'today'), { name: 'TypeError', message: /today/ });
});

// --- nextFollowUpDate -----------------------------------------------------------------------------

const NEXT_CASES = [
  ['is today when a follow-up is already due', missedBill(), priya(), TODAY, TODAY],
  ['is the first day past the limit when that comes before the promise', promisedBill(), contactOf(), TODAY, DAY_46],
  ['is the day after the promise once a call has been made past the limit',
    promisedBill('2026-12-10', { calls: [callOn(TODAY, 'vague'), callOn(DAY_46, 'promised')] }),
    contactOf(), '2026-11-28', '2026-12-11'],
  ['is tomorrow after a "call later" call today', billOf({ calls: [callOn(TODAY, 'call_later')] }), contactOf(), TODAY, '2026-11-21'],
  ['is three days after a "vague" call', billOf({ calls: [callOn(TODAY, 'vague')] }), contactOf(), '2026-11-21', '2026-11-23'],
  ['is null for a bill the owner has not started', billOf({ billDate: '2026-09-15' }), contactOf(), TODAY, null],
  ['is null for a paused contact', missedBill(), priya({ paused: true }), TODAY, null],
  ['is null for a contact who asked not to be called', missedBill(), priya({ doNotCall: true }), TODAY, null],
  ['is null for a paid bill', missedBill({ paid: true }), priya(), TODAY, null],
  ['is null after three automatic calls', billOf({ calls: threeAutoCalls }), contactOf(), TODAY, null],
  ['is null when nothing is left to wait for',
    billOf({ billDate: '2026-09-15', calls: [{ ...OLD_CALL, date: '2026-11-19' }] }), contactOf(), TODAY, null],
];

for (const [name, bill, contact, today, expected] of NEXT_CASES) {
  test(`nextFollowUpDate ${name}`, () => {
    const result = nextFollowUpDate(bill, contact, today);

    assert.equal(result, expected);
  });
}

test('nextFollowUpDate is the first day on which followUpDue says yes, for every fixture', () => {
  const firstDueDay = (bill, contact, today) => Array.from({ length: SCAN_DAYS }, (_, n) => addDays(today, n))
    .find((day) => followUpDue(bill, contact, day) !== null) ?? null;

  for (const [name, bill, contact, today] of [...DUE_CASES, ...NEXT_CASES]) {
    assert.equal(nextFollowUpDate(bill, contact, today), firstDueDay(bill, contact, today), name);
  }
});

test('nextFollowUpDate throws a clear error for a bad date', () => {
  assert.throws(() => nextFollowUpDate(missedBill(), priya(), 'soon'), { name: 'TypeError', message: /today/ });
});

// --- No argument is changed -----------------------------------------------------------------------

test('no function changes its arguments', () => {
  const contacts = deepFreeze([contactOf(), priya({ paused: false, doNotCall: false })]);
  const bills = deepFreeze([promisedBill(), missedBill({ calls: [callOn('2026-11-10', 'vague')] })]);

  assert.doesNotThrow(() => {
    mayCall(contacts[0], bills[0]);
    followUpDue(bills[1], contacts[1], TODAY);
    dueFollowUps(bills, contacts, '2026-12-01');
    nextFollowUpDate(bills[0], contacts[0], TODAY);
  });
});
