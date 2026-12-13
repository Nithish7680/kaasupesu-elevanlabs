// "Load sample bills" on Settings (src/sample.js): seven sample buyers across every group on Bills. The seed stays
// as it is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_BILL_IDS, addSampleData, hasSampleData } from '../src/sample.js';
import { BILLS, CONTACTS, TODAY } from '../src/lines.js';
import { toSaved, fromSaved } from '../src/store.js';
import { groupCounts } from '../src/groups.js';

const SEED = Object.freeze({
  today: TODAY, bills: BILLS, contacts: CONTACTS, settings: Object.freeze({ upiId: '', borrowRatePercent: null }),
});

test('addSampleData adds twelve sample buyers and their bills after the seed', () => {
  const next = addSampleData(SEED);
  assert.equal(SAMPLE_BILL_IDS.length, 12);
  assert.equal(next.bills.length, BILLS.length + 12);
  assert.equal(next.contacts.length, CONTACTS.length + 12);
  assert.deepEqual(next.bills.slice(0, BILLS.length), [...BILLS]);
  assert.deepEqual(next.contacts.slice(0, CONTACTS.length), [...CONTACTS]);
});

test('hasSampleData is true only once the sample bills are in', () => {
  assert.equal(hasSampleData(SEED), false);
  assert.equal(hasSampleData(addSampleData(SEED)), true);
});

test('addSampleData a second time adds nothing', () => {
  const once = addSampleData(SEED);
  const twice = addSampleData(once);
  assert.deepEqual(twice.bills.map((b) => b.id), once.bills.map((b) => b.id));
  assert.deepEqual(twice.contacts.map((c) => c.id), once.contacts.map((c) => c.id));
});

test('with the seed on 20 November 2026, the sample data puts bills in every group on Bills', () => {
  const next = addSampleData(SEED);
  assert.deepEqual(groupCounts(next.bills, next.contacts, TODAY), { all: 14, active: 2, unpaid: 6, callback: 2, paused: 1, paid: 3 });
});

test('the sample data passes the saved-data checks after a save and a load', () => {
  const next = { ...SEED, ...addSampleData(SEED) };
  const loaded = fromSaved(JSON.stringify(toSaved(next)), SEED);
  assert.equal(loaded.ok, true, loaded.reason);
  assert.deepEqual(loaded.data.bills.map((b) => b.id), next.bills.map((b) => b.id));
  assert.deepEqual(groupCounts(loaded.data.bills, loaded.data.contacts, TODAY), groupCounts(next.bills, next.contacts, TODAY));
});

test('the sample calls come from the call engine: a promise of 30 November, and a time to call back', () => {
  const { bills } = addSampleData(SEED);
  const karthik = bills.find((b) => b.id === 'b-sample-karthik');
  assert.equal(karthik.promisedDate, '2026-11-30');
  assert.equal(karthik.calls.at(-1).outcome, 'promised');
  assert.equal(karthik.calls.at(-1).date, '2026-11-18');
  const farida = bills.find((b) => b.id === 'b-sample-farida');
  assert.equal(farida.calls.at(-1).outcome, 'call_later');
  assert.equal(farida.calls.at(-1).summary.detail, 'kal subah 11 baje');
  const sunita = bills.find((b) => b.id === 'b-sample-sunita');
  assert.equal(sunita.promisedDate, '2026-11-25');
  const david = bills.find((b) => b.id === 'b-sample-david');
  assert.deepEqual([david.paid, david.paidSource, david.paidDate], [true, 'buyer', '2026-11-10']);
  const abdul = bills.find((b) => b.id === 'b-sample-abdul');
  assert.deepEqual([abdul.disputed, abdul.calls.at(-1).outcome], [true, 'dispute']);
});

test('addSampleData does not change its argument', () => {
  const state = Object.freeze({ bills: Object.freeze([...BILLS]), contacts: Object.freeze([...CONTACTS]) });
  assert.doesNotThrow(() => addSampleData(state));
  assert.equal(state.bills.length, BILLS.length);
});
