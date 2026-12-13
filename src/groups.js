// How Bills sorts the bills into groups, and the row for each buyer on Contacts. Pure: 'today' is an argument,
// because the demo's date moves, and nothing here changes its arguments.

import { billStatus } from './flows.js';
import { daysBetween } from './parse.js';

// The groups in the order Bills shows them. A bill is in exactly one group.
export const BILL_GROUPS = Object.freeze([
  Object.freeze({ id: 'active', label: 'Active calls' }), // the buyer promised a date that is not past yet
  Object.freeze({ id: 'unpaid', label: 'Unpaid' }), // not called yet, a missed promise, a dispute or no clear answer
  Object.freeze({ id: 'callback', label: 'Call back' }), // in the last call, the buyer asked to be called later
  Object.freeze({ id: 'paused', label: 'Paused' }), // paused by the owner, or the buyer asked not to be called
  Object.freeze({ id: 'paid', label: 'Paid' }),
]);
export const BILL_FILTERS = Object.freeze(['all', ...BILL_GROUPS.map((group) => group.id)]);

const lastOutcome = (bill) => (Array.isArray(bill.calls) ? bill.calls.at(-1)?.outcome ?? null : null);

/**
 * The group of one bill on a given day. Paid comes first, then a buyer KaasuPesu must not call.
 * @param {{ paid: boolean, disputed: boolean, promisedDate: string|null, calls?: object[] }} bill
 * @param {{ paused?: boolean, doNotCall?: boolean } | undefined} contact
 * @param {string} today YYYY-MM-DD
 * @returns {'active'|'unpaid'|'callback'|'paused'|'paid'}
 */
export function billGroup(bill, contact, today) {
  if (bill.paid) return 'paid';
  if (contact?.paused || contact?.doNotCall) return 'paused';
  if (lastOutcome(bill) === 'call_later') return 'callback';
  if (!bill.disputed && bill.promisedDate && bill.promisedDate >= today) return 'active';
  return 'unpaid';
}

/**
 * The number of bills in each group, and in all of them.
 * @returns {{ all: number, active: number, unpaid: number, callback: number, paused: number, paid: number }}
 */
export function groupCounts(bills, contacts, today) {
  const byId = new Map(contacts.map((contact) => [contact.id, contact]));
  const groups = bills.map((bill) => billGroup(bill, byId.get(bill.contactId), today));
  return Object.fromEntries(BILL_FILTERS.map((id) => [id, id === 'all' ? groups.length : groups.filter((group) => group === id).length]));
}

function callState(contact) {
  if (contact.doNotCall) return 'Asked not to call';
  return contact.paused ? 'Paused' : 'Calls on';
}

/**
 * One row for each contact, sorted by name: the bill count, the unpaid total, and whether KaasuPesu may call them.
 * @returns {{ id: string, name: string, business: string, city: string, language: string, bills: number, due: number, state: string, mayCall: boolean }[]}
 */
export function contactRows(contacts, bills) {
  return contacts
    .map((contact) => {
      const own = bills.filter((bill) => bill.contactId === contact.id);
      return {
        id: contact.id, name: contact.name, business: contact.business, city: contact.city, language: contact.language,
        bills: own.length,
        due: own.filter((bill) => !bill.paid).reduce((sum, bill) => sum + bill.amount, 0),
        state: callState(contact),
        mayCall: !contact.paused && !contact.doNotCall,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

const callsOf = (bill) => (Array.isArray(bill.calls) ? bill.calls : []);

/**
 * One buyer for the sheet on Contacts: the row's totals, the amount paid, the number of calls, and one item for each
 * bill with its status, its age in days and its last call. Null when there is no such contact.
 */
export function contactDetail(contactId, contacts, bills, today) {
  const contact = contacts.find((c) => c.id === contactId);
  if (!contact) return null;
  const own = bills.filter((bill) => bill.contactId === contactId);
  return {
    ...contactRows([contact], own)[0],
    paused: Boolean(contact.paused),
    doNotCall: Boolean(contact.doNotCall),
    paidTotal: own.filter((bill) => bill.paid).reduce((sum, bill) => sum + bill.amount, 0),
    callCount: own.reduce((sum, bill) => sum + callsOf(bill).length, 0),
    billItems: own.map((bill) => {
      const last = callsOf(bill).at(-1);
      return {
        id: bill.id, amount: bill.amount, billDate: bill.billDate, days: daysBetween(bill.billDate, today),
        status: billStatus(bill, today), promisedDate: bill.promisedDate ?? null, invoiceNo: bill.invoiceNo ?? null,
        lastCall: last ? { date: last.date ?? null, outcome: last.outcome ?? null } : null,
      };
    }),
  };
}
