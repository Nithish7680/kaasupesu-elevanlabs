// The owner's controls on Bills and the one rule a call's outcome sets on the buyer (Round 3, plan items 3 and 4).
// Pure: each function returns a new object, or the one it was given when nothing changes, and never changes its
// argument. A field that old saved data lacks counts as empty.
import { isIsoDay } from './interest.js';
import { parseInvoiceNo } from './invoice.js';

const PAID_SOURCES = Object.freeze(['buyer', 'owner', 'upi']);

function requireObject(value, name) {
  if (!value || typeof value !== 'object') throw new TypeError(`${name} must be an object`);
}

/**
 * The bill marked paid on paidDate by source. A bill already paid on a known day keeps that day and source.
 * @param {object} bill
 * @param {string} paidDate YYYY-MM-DD
 * @param {'buyer'|'owner'|'upi'} source
 * @returns {object}
 */
export function markPaid(bill, paidDate, source) {
  requireObject(bill, 'bill');
  if (!isIsoDay(paidDate)) throw new TypeError(`paidDate must be a real day written YYYY-MM-DD, not ${String(paidDate)}`);
  if (!PAID_SOURCES.includes(source)) throw new TypeError(`source must be one of ${PAID_SOURCES.join(', ')}`);
  if (bill.paid && bill.paidDate) return bill;
  return { ...bill, paid: true, paidDate, paidSource: source };
}

/**
 * The bill with its invoice number set, or removed when invoiceNo is null. The same bill when nothing changes.
 * @param {object} bill
 * @param {string|null} invoiceNo at most 24 letters, digits, spaces or / . _ -, starting with a letter or digit
 * @returns {object}
 */
export function setInvoiceNo(bill, invoiceNo) {
  requireObject(bill, 'bill');
  const parsed = invoiceNo === null ? { ok: true, value: null } : parseInvoiceNo(invoiceNo);
  if (!parsed.ok) throw new TypeError('invoiceNo must be up to 24 letters, digits, spaces or / . _ -, starting with a letter or digit');
  if ((bill.invoiceNo ?? null) === parsed.value) return bill;
  return { ...bill, invoiceNo: parsed.value };
}

/**
 * The contact with KaasuPesu's calls to them paused (true) or resumed (false).
 * @param {object} contact
 * @param {boolean} paused
 * @returns {object}
 */
export function setPaused(contact, paused) {
  requireObject(contact, 'contact');
  if (typeof paused !== 'boolean') throw new TypeError('paused must be true or false');
  return { ...contact, paused };
}

/**
 * After a call: a buyer who asked not to be called again is never called by KaasuPesu again.
 * @param {object} contact
 * @param {string|null} outcome the call's outcome
 * @returns {object}
 */
export function applyContactOutcome(contact, outcome) {
  requireObject(contact, 'contact');
  return outcome === 'stop_calling' ? { ...contact, doNotCall: true } : contact;
}
