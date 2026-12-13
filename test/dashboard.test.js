// The Dashboard tab (src/dashboard.js): the owner's numbers, the bills by group and by age, the promises due and the
// top dues, all from the state the screen already holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ownerDashboard, AGE_BUCKETS, ownerBrief, partOfDay, GOOD_WORDS, CALL_LIST_MAX } from '../src/dashboard.js';
import { mayCall } from '../src/followups.js';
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

// The brief at the top of the Dashboard: a greeting for the hour, a good word, a headline and whom to call today.
test('the greeting follows the hour: morning before noon, afternoon before 5 pm, evening after', () => {
  assert.deepEqual([0, 11, 12, 16, 17, 23].map(partOfDay), ['morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening']);
  assert.equal(ownerBrief(SEED, 9).greeting, 'Good morning');
  assert.equal(ownerBrief(SEED, 13).greeting, 'Good afternoon');
  assert.equal(ownerBrief(SEED, 19).greeting, 'Good evening');
});

test('on the seed, call Priya first for her missed promise, then John, who was never called and is past 45 days', () => {
  const brief = ownerBrief(SEED, 10);
  assert.equal(brief.toCall, 2);
  assert.deepEqual(brief.calls.map((c) => [c.name, c.reason, c.amount, c.pastLimit, c.billId]), [
    ['Priya', 'missed_promise', 25000, false, 'b-priya'], ['John', 'first_call', 18000, true, 'b-john'],
  ]);
  assert.deepEqual(brief.calls.map((c) => c.label), ['Promise of 15 Nov missed', 'Not called yet']);
  assert.equal(brief.headline, '2 buyers to call today. Start with Priya: ₹25,000, promise of 15 Nov missed.');
});

test('the call list leaves out a paused buyer, a disputed bill, a paid bill and a bill with a promise still to come', () => {
  const contacts = CONTACTS.map((c) => (c.id === 'john' ? { ...c, paused: true } : c));
  const bills = BILLS.map((b) => (b.id === 'b-priya' ? { ...b, disputed: true } : b));
  assert.deepEqual(ownerBrief({ ...SEED, contacts, bills }, 10).calls, []);
  const paid = BILLS.map((b) => ({ ...b, paid: true }));
  assert.equal(ownerBrief({ ...SEED, bills: paid }, 10).toCall, 0);
  const waiting = BILLS.map((b) => ({ ...b, promisedDate: '2026-11-30', promises: [{ date: '2026-11-30', madeOn: '2026-11-18' }] }));
  assert.equal(ownerBrief({ ...SEED, bills: waiting }, 10).toCall, 0);
});

test('with nobody to call, the headline says so', () => {
  const paid = BILLS.map((b) => ({ ...b, paid: true }));
  assert.equal(ownerBrief({ ...SEED, bills: paid }, 10).headline, 'Nothing is due today. Every bill is paid.');
  const waiting = BILLS.map((b) => ({ ...b, promisedDate: '2026-11-30', promises: [{ date: '2026-11-30', madeOn: '2026-11-18' }] }));
  assert.equal(ownerBrief({ ...SEED, bills: waiting }, 10).headline, 'No calls today. KaasuPesu is waiting on the promises.');
});

test('with the sample bills, the call list shows at most three, most urgent first, and only buyers it may call', () => {
  const state = { ...SEED, ...addSampleData(SEED) };
  const brief = ownerBrief(state, 10);
  const order = ['missed_promise', 'callback', 'legal_limit', 'no_date', 'first_call'];
  assert.ok(brief.calls.length <= CALL_LIST_MAX && brief.calls.length > 0);
  assert.ok(brief.toCall >= brief.calls.length);
  const ranks = brief.calls.map((c) => order.indexOf(c.reason));
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
  brief.calls.forEach((c) => {
    const bill = state.bills.find((b) => b.id === c.billId);
    assert.ok(mayCall(state.contacts.find((x) => x.id === bill.contactId), bill).ok, c.name);
  });
});

test('the good word comes from a fixed list and changes with the demo day', () => {
  const one = ownerBrief(SEED, 10).goodWord;
  const next = ownerBrief({ ...SEED, today: '2026-11-21' }, 10).goodWord;
  assert.ok(GOOD_WORDS.includes(one) && GOOD_WORDS.includes(next));
  assert.notEqual(one, next);
});

test('the facts for GPT hold the part of day, the business, the count and the names with their reasons, and no digit in any text', () => {
  const { facts } = ownerBrief(SEED, 15);
  assert.deepEqual(facts, {
    part: 'afternoon', business: 'Lakshmi Fabrics', toCall: 2,
    calls: [{ name: 'Priya', reason: 'missed a promise' }, { name: 'John', reason: 'not called yet, past the legal limit' }],
  });
  const sample = ownerBrief({ ...SEED, ...addSampleData(SEED) }, 15).facts;
  assert.equal(/\d/.test(JSON.stringify(sample.calls)), false);
});
