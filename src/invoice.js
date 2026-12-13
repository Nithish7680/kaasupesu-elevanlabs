// The invoice number on a bill, and the bill page the owner reads and the buyer is shown. The number is optional:
// a bill without one still works. Pure: no clock, no network, and no change to any argument.
import { daysBetween } from './parse.js';
import { rupees, dayMonth } from './lines.js';

export const INVOICE_NO_MAX = 24;
// Starts with a letter or digit; then letters, digits, spaces and / . _ - only. Nothing that is markup.
const INVOICE_NO_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 /._-]*$/;
const NOT_SET = 'Not set';

/**
 * Reads what the owner typed for an invoice number. An empty box means "remove the number".
 * @param {unknown} text
 * @returns {{ ok: true, value: string|null } | { ok: false }}
 */
export function parseInvoiceNo(text) {
  if (typeof text !== 'string') return { ok: false };
  const value = text.trim().replace(/\s+/g, ' ');
  if (value === '') return { ok: true, value: null };
  return value.length <= INVOICE_NO_MAX && INVOICE_NO_PATTERN.test(value) ? { ok: true, value } : { ok: false };
}

const fullDate = (iso) => `${dayMonth(iso)} ${iso.slice(0, 4)}`;

function requirePart(value, what) {
  if (!value || typeof value !== 'object') throw new Error(`A bill page needs ${what}.`);
}

/**
 * The bill as a page: who bills whom, and one labelled row for each fact. Text only; the screen lays it out.
 * @param {{ bill: object, contact: object, owner: object, today: string, upiId: string }} parts
 * @returns {{ title: string, supplier: string, buyer: string, rows: string[][] }}
 */
export function billPage({ bill, contact, owner, today, upiId } = {}) {
  requirePart(bill, 'a bill');
  requirePart(contact, 'the buyer');
  requirePart(owner, 'the owner');
  if (typeof today !== 'string') throw new Error('A bill page needs today as YYYY-MM-DD.');
  return {
    title: 'Bill',
    supplier: `${owner.business}, ${owner.city}`,
    buyer: `${contact.name}, ${contact.business}, ${contact.city}`,
    rows: [
      ['Invoice number', bill.invoiceNo || NOT_SET],
      ['Bill date', fullDate(bill.billDate)],
      ['Days since the bill', String(daysBetween(bill.billDate, today))],
      ...(bill.promisedDate ? [['Promised date', fullDate(bill.promisedDate)]] : []),
      ['Amount', `₹${rupees(bill.amount)}`],
      ['Pay to (UPI ID)', upiId || NOT_SET],
    ],
  };
}
