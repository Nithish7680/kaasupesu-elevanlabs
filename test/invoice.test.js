// The invoice number and the bill page (src/invoice.js, and setInvoiceNo in src/actions.js). Pure. The fixtures are
// this file's own.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseInvoiceNo, billPage, INVOICE_NO_MAX } from '../src/invoice.js';
import { setInvoiceNo } from '../src/actions.js';

const OWNER = Object.freeze({ business: 'Lakshmi Fabrics', city: 'Tiruppur', udyamRegistered: true, size: 'micro', kind: 'manufacturer' });
const PRIYA = Object.freeze({ id: 'priya', name: 'Priya', business: 'Kovai Stores', city: 'Coimbatore', language: 'ta' });
const BILL = Object.freeze({
  id: 'b-priya', contactId: 'priya', amount: 25000, billDate: '2026-10-20', promisedDate: '2026-11-15',
  paid: false, disputed: false, language: null, calls: [],
});
const TODAY = '2026-11-20';

test('parseInvoiceNo keeps a normal invoice number', () => {
  assert.deepEqual(parseInvoiceNo('LF-2026/118'), { ok: true, value: 'LF-2026/118' });
  assert.deepEqual(parseInvoiceNo('INV.0042_A'), { ok: true, value: 'INV.0042_A' });
});

test('parseInvoiceNo trims the ends and joins runs of spaces', () => {
  assert.deepEqual(parseInvoiceNo('  INV   12  '), { ok: true, value: 'INV 12' });
});

test('parseInvoiceNo reads an empty box as "remove the number"', () => {
  assert.deepEqual(parseInvoiceNo(''), { ok: true, value: null });
  assert.deepEqual(parseInvoiceNo('   '), { ok: true, value: null });
});

test('parseInvoiceNo refuses markup, a leading symbol, non-text and a number that is too long', () => {
  for (const text of ['<b>1</b>', '-12', 'a'.repeat(INVOICE_NO_MAX + 1), 'INV#1', "x'y", undefined, 42]) {
    assert.equal(parseInvoiceNo(text).ok, false, String(text));
  }
});

test('parseInvoiceNo accepts a number of exactly the longest length', () => {
  assert.equal(parseInvoiceNo('a'.repeat(INVOICE_NO_MAX)).ok, true);
});

test('setInvoiceNo returns a new bill with the number and leaves the old one alone', () => {
  const next = setInvoiceNo(BILL, 'LF-118');
  assert.equal(next.invoiceNo, 'LF-118');
  assert.equal(next.amount, BILL.amount);
  assert.notEqual(next, BILL);
  assert.equal('invoiceNo' in BILL, false);
});

test('setInvoiceNo returns the same bill when nothing changes', () => {
  const numbered = setInvoiceNo(BILL, 'LF-118');
  assert.equal(setInvoiceNo(numbered, 'LF-118'), numbered);
  assert.equal(setInvoiceNo(BILL, null), BILL);
});

test('setInvoiceNo with null removes the number', () => {
  assert.equal(setInvoiceNo(setInvoiceNo(BILL, 'LF-118'), null).invoiceNo, null);
});

test('setInvoiceNo refuses a number that parseInvoiceNo refuses', () => {
  assert.throws(() => setInvoiceNo(BILL, '<script>'), TypeError);
  assert.throws(() => setInvoiceNo(null, 'LF-1'), TypeError);
});

test('the bill page lists the invoice, the dates, the amount and the parties', () => {
  const page = billPage({ bill: { ...BILL, invoiceNo: 'LF-2026/118' }, contact: PRIYA, owner: OWNER, today: TODAY, upiId: 'lakshmi@okaxis' });
  assert.equal(page.supplier, 'Lakshmi Fabrics, Tiruppur');
  assert.equal(page.buyer, 'Priya, Kovai Stores, Coimbatore');
  assert.deepEqual(page.rows, [
    ['Invoice number', 'LF-2026/118'],
    ['Bill date', '20 October 2026'],
    ['Days since the bill', '31'],
    ['Promised date', '15 November 2026'],
    ['Amount', '₹25,000'],
    ['Pay to (UPI ID)', 'lakshmi@okaxis'],
  ]);
});

test('the bill page says "Not set" for what the owner has not given, and skips a missing promise', () => {
  const page = billPage({ bill: { ...BILL, promisedDate: null }, contact: PRIYA, owner: OWNER, today: TODAY, upiId: '' });
  const labels = page.rows.map(([label]) => label);
  assert.equal(labels.includes('Promised date'), false);
  assert.deepEqual(page.rows[0], ['Invoice number', 'Not set']);
  assert.deepEqual(page.rows.at(-1), ['Pay to (UPI ID)', 'Not set']);
});

test('the bill page refuses a missing bill, buyer or owner', () => {
  assert.throws(() => billPage({ contact: PRIYA, owner: OWNER, today: TODAY, upiId: '' }), Error);
  assert.throws(() => billPage({ bill: BILL, owner: OWNER, today: TODAY, upiId: '' }), Error);
  assert.throws(() => billPage({ bill: BILL, contact: PRIYA, today: TODAY, upiId: '' }), Error);
});
