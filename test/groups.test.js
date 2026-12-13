// Bills sorts each bill into one group (src/groups.js): Active calls, Unpaid, Call back, Paused or Paid. Contacts
// shows one row for each buyer with the unpaid total.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BILL_GROUPS, BILL_FILTERS, billGroup, groupCounts, contactRows, contactDetail, filterContacts, CONTACT_LANGUAGES, CONTACT_STATES,
} from '../src/groups.js';

const TODAY = '2026-11-20';
const bill = (fields = {}) => ({
  id: 'b-1', contactId: 'c-1', amount: 1000, billDate: '2026-10-20', promisedDate: null, paid: false, disputed: false,
  calls: [], ...fields,
});
const contact = (fields = {}) => ({
  id: 'c-1', name: 'Asha', business: 'Asha Stores', city: 'Salem', language: 'ta', paused: false, doNotCall: false,
  ...fields,
});

test('Bills has five groups in this order, and a filter for each group and for all', () => {
  assert.deepEqual(BILL_GROUPS.map((group) => group.label), ['Active calls', 'Unpaid', 'Call back', 'Paused', 'Paid']);
  assert.deepEqual(BILL_FILTERS, ['all', 'active', 'unpaid', 'callback', 'paused', 'paid']);
});

test('a paid bill is in Paid, even when its buyer is paused', () => {
  assert.equal(billGroup(bill({ paid: true }), contact({ paused: true }), TODAY), 'paid');
});

test('a buyer paused by the owner, or who asked not to be called, puts an unpaid bill in Paused', () => {
  assert.equal(billGroup(bill({ promisedDate: '2026-11-30' }), contact({ paused: true }), TODAY), 'paused');
  assert.equal(billGroup(bill(), contact({ doNotCall: true }), TODAY), 'paused');
});

test('a last call where the buyer asked to be called later puts the bill in Call back', () => {
  const calls = [{ outcome: 'promised' }, { outcome: 'call_later' }];
  assert.equal(billGroup(bill({ promisedDate: '2026-11-30', calls }), contact(), TODAY), 'callback');
});

test('an earlier call-back request does not count once a later call has another outcome', () => {
  const calls = [{ outcome: 'call_later' }, { outcome: 'unclear' }];
  assert.equal(billGroup(bill({ calls }), contact(), TODAY), 'unpaid');
});

test('a promise for today or a later day is an active call, and a missed promise is unpaid', () => {
  assert.equal(billGroup(bill({ promisedDate: TODAY }), contact(), TODAY), 'active');
  assert.equal(billGroup(bill({ promisedDate: '2026-11-30' }), contact(), TODAY), 'active');
  assert.equal(billGroup(bill({ promisedDate: '2026-11-19' }), contact(), TODAY), 'unpaid');
});

test('a bill not called yet, or a disputed bill, is unpaid', () => {
  assert.equal(billGroup(bill(), contact(), TODAY), 'unpaid');
  assert.equal(billGroup(bill({ disputed: true, promisedDate: '2026-11-30' }), contact(), TODAY), 'unpaid');
});

test('a bill with no contact, or with no calls in old saved data, still gets a group', () => {
  assert.equal(billGroup(bill(), undefined, TODAY), 'unpaid');
  assert.equal(billGroup(bill({ calls: undefined }), contact(), TODAY), 'unpaid');
});

test('groupCounts counts the bills in each group and all of them', () => {
  const contacts = [contact(), contact({ id: 'c-2', paused: true })];
  const bills = [
    bill({ id: 'b-1', paid: true }), bill({ id: 'b-2', promisedDate: '2026-11-30' }), bill({ id: 'b-3', contactId: 'c-2' }),
    bill({ id: 'b-4' }), bill({ id: 'b-5', calls: [{ outcome: 'call_later' }] }),
  ];
  assert.deepEqual(groupCounts(bills, contacts, TODAY), { all: 5, active: 1, unpaid: 1, callback: 1, paused: 1, paid: 1 });
});

test('contactRows gives one row for each contact, by name, with the unpaid total, the bill count and the call state', () => {
  const contacts = [
    contact({ id: 'c-2', name: 'Zara', doNotCall: true }), contact(), contact({ id: 'c-3', name: 'Bala', paused: true }),
  ];
  const bills = [
    bill({ id: 'b-1', amount: 5000 }), bill({ id: 'b-2', amount: 2000, paid: true }),
    bill({ id: 'b-3', contactId: 'c-2', amount: 700 }),
  ];
  assert.deepEqual(contactRows(contacts, bills).map((row) => [row.name, row.bills, row.due, row.state, row.mayCall]), [
    ['Asha', 2, 5000, 'Calls on', true],
    ['Bala', 0, 0, 'Paused', false],
    ['Zara', 1, 700, 'Asked not to call', false],
  ]);
});

test('contactDetail gives one buyer\'s totals and one item for each bill, with its status, age and last call', () => {
  const contacts = [contact({ paused: true })];
  const bills = [
    bill({ id: 'b-1', amount: 5000, promisedDate: '2026-11-30', invoiceNo: 'LF-1', calls: [{ date: '2026-11-18', outcome: 'promised' }] }),
    bill({ id: 'b-2', amount: 2000, paid: true }),
    bill({ id: 'b-3', contactId: 'c-2', amount: 700 }),
  ];
  const detail = contactDetail('c-1', contacts, bills, TODAY);
  assert.deepEqual([detail.name, detail.due, detail.paidTotal, detail.callCount, detail.state, detail.paused],
    ['Asha', 5000, 2000, 1, 'Paused', true]);
  assert.deepEqual(detail.billItems.map((item) => [item.id, item.status, item.days, item.invoiceNo, item.lastCall]), [
    ['b-1', 'Promised', 31, 'LF-1', { date: '2026-11-18', outcome: 'promised' }],
    ['b-2', 'Paid', 31, null, null],
  ]);
});

test('contactRows with a day adds the last activity, a bill past 45 days, an open promise and the call state id', () => {
  const bills = [
    bill({ id: 'b-1', billDate: '2026-09-01', promisedDate: '2026-11-25', calls: [{ date: '2026-11-02', outcome: 'promised' }] }),
    bill({ id: 'b-2', contactId: 'c-2', billDate: '2026-10-10', paid: true, paidDate: '2026-11-12' }),
  ];
  const contacts = [contact(), contact({ id: 'c-2', name: 'Bala', paused: true }), contact({ id: 'c-3', name: 'Chitra', doNotCall: true })];
  assert.deepEqual(contactRows(contacts, bills, TODAY).map((r) => [r.name, r.lastActivity, r.pastLimit, r.openPromise, r.stateId]), [
    ['Asha', '2026-11-02', true, true, 'on'], ['Bala', '2026-11-12', false, false, 'paused'], ['Chitra', null, false, false, 'stop'],
  ]);
});

test('filterContacts keeps the buyers that pass the language, call-state and month filters', () => {
  const rows = [
    { language: 'ta', stateId: 'on', lastActivity: '2026-11-18' }, { language: 'hi', stateId: 'paused', lastActivity: '2026-10-30' },
    { language: 'en', stateId: 'stop', lastActivity: null }, { language: 'ta', stateId: 'on', lastActivity: '2026-10-02' },
  ];
  assert.equal(filterContacts(rows, {}, TODAY).length, 4);
  assert.equal(filterContacts(rows, { language: 'ta' }, TODAY).length, 2);
  assert.equal(filterContacts(rows, { state: 'paused' }, TODAY).length, 1);
  assert.equal(filterContacts(rows, { period: 'last' }, TODAY).length, 2);
  assert.equal(filterContacts(rows, { language: 'ta', period: 'this' }, TODAY).length, 1);
});

test('filterContacts finds buyers by a search in the name, the business or the city', () => {
  const rows = [
    { name: 'Karthik', business: 'Karthik Traders', city: 'Madurai', language: 'ta', stateId: 'on', lastActivity: null },
    { name: 'Meena', business: 'Meena Silks', city: 'Kanchipuram', language: 'ta', stateId: 'on', lastActivity: null },
  ];
  assert.deepEqual(filterContacts(rows, { search: 'silk' }, TODAY).map((r) => r.name), ['Meena']);
  assert.deepEqual(filterContacts(rows, { search: ' MADURAI ' }, TODAY).map((r) => r.name), ['Karthik']);
  assert.deepEqual(filterContacts(rows, { search: 'meena', language: 'hi' }, TODAY), []);
  assert.equal(filterContacts(rows, { search: '' }, TODAY).length, 2);
});

test('the contact filters list the languages and the call states', () => {
  assert.deepEqual(CONTACT_LANGUAGES.map((o) => [o.id, o.label]), [['all', 'All'], ['hi', 'Hindi'], ['ta', 'Tamil'], ['en', 'English']]);
  assert.deepEqual(CONTACT_STATES.map((o) => [o.id, o.label]), [['all', 'All'], ['on', 'Calls on'], ['paused', 'Paused'], ['stop', 'Asked not to call']]);
});

test('contactDetail is null for a contact that does not exist', () => {
  assert.equal(contactDetail('nobody', [contact()], [], TODAY), null);
});

test('groupCounts and contactRows do not change their arguments', () => {
  const contacts = Object.freeze([Object.freeze(contact({ id: 'c-2', name: 'Zara' })), Object.freeze(contact())]);
  const bills = Object.freeze([Object.freeze(bill())]);
  assert.doesNotThrow(() => groupCounts(bills, contacts, TODAY));
  assert.doesNotThrow(() => contactRows(contacts, bills));
  assert.deepEqual(contacts.map((c) => c.name), ['Zara', 'Asha']);
});
