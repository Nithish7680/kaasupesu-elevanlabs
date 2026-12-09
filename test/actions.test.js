// The owner's controls and the after-call rule for a contact (src/actions.js): each returns a new object and never
// changes its argument.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markPaid, setPaused, applyContactOutcome } from '../src/actions.js';
import { BILLS, CONTACTS } from '../src/lines.js';

const john = BILLS.find((bill) => bill.id === 'b-john');
const priya = CONTACTS.find((contact) => contact.id === 'priya');

test('markPaid returns a new bill that is paid, with the day and who marked it', () => {
  // Arrange
  const before = structuredClone(john);

  // Act
  const paid = markPaid(john, '2026-11-20', 'owner');

  // Assert
  assert.equal(paid.paid, true);
  assert.equal(paid.paidDate, '2026-11-20');
  assert.equal(paid.paidSource, 'owner');
  assert.equal(paid.amount, john.amount);
  assert.notEqual(paid, john);
  assert.deepEqual(john, before);
});

test('markPaid keeps the first paid day and source of a bill already marked paid', () => {
  const first = markPaid(john, '2026-11-20', 'buyer');
  const again = markPaid(first, '2026-11-25', 'owner');
  assert.equal(again.paidDate, '2026-11-20');
  assert.equal(again.paidSource, 'buyer');
});

test('markPaid fills in the day of a bill that says paid but has no paid day', () => {
  const claimed = { ...john, paid: true };
  const marked = markPaid(claimed, '2026-11-22', 'owner');
  assert.equal(marked.paidDate, '2026-11-22');
  assert.equal(marked.paidSource, 'owner');
});

test('markPaid refuses a bad day, a bad source or no bill', () => {
  assert.throws(() => markPaid(john, '22 Nov', 'owner'), TypeError);
  assert.throws(() => markPaid(john, '2026-02-30', 'owner'), TypeError);
  assert.throws(() => markPaid(john, '2026-11-20', 'bank'), TypeError);
  assert.throws(() => markPaid(null, '2026-11-20', 'owner'), TypeError);
});

test('setPaused returns a new contact with the pause on or off, and the rest kept', () => {
  const before = structuredClone(priya);
  const paused = setPaused(priya, true);
  assert.equal(paused.paused, true);
  assert.equal(paused.name, 'Priya');
  assert.equal(setPaused(paused, false).paused, false);
  assert.deepEqual(priya, before);
});

test('setPaused refuses a value that is not true or false', () => {
  assert.throws(() => setPaused(priya, 'yes'), TypeError);
  assert.throws(() => setPaused(undefined, true), TypeError);
});

test('applyContactOutcome marks a buyer who asked not to be called, and leaves every other outcome alone', () => {
  const before = structuredClone(priya);
  const stopped = applyContactOutcome(priya, 'stop_calling');
  assert.equal(stopped.doNotCall, true);
  assert.notEqual(stopped, priya);
  assert.deepEqual(priya, before);
  for (const outcome of ['promised', 'vague', 'paid', 'dispute', 'call_later', 'wrong_person', 'unclear', null]) {
    assert.equal(applyContactOutcome(priya, outcome), priya);
  }
});

test('applyContactOutcome refuses no contact', () => {
  assert.throws(() => applyContactOutcome(null, 'stop_calling'), TypeError);
});
