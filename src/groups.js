// How Bills sorts the bills into groups, and the row for each buyer on Contacts. Pure: 'today' is an argument,
// because the demo's date moves, and nothing here changes its arguments.

import { billStatus, LEGAL_DAYS } from './flows.js';
import { periodOf } from './audit-filters.js';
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

// The Contacts filters, in the order the buttons show them.
export const CONTACT_LANGUAGES = Object.freeze([
  Object.freeze({ id: 'all', label: 'All' }), Object.freeze({ id: 'hi', label: 'Hindi' }),
  Object.freeze({ id: 'ta', label: 'Tamil' }), Object.freeze({ id: 'en', label: 'English' }),
]);
export const CONTACT_STATES = Object.freeze([
  Object.freeze({ id: 'all', label: 'All' }), Object.freeze({ id: 'on', label: 'Calls on' }),
  Object.freeze({ id: 'paused', label: 'Paused' }), Object.freeze({ id: 'stop', label: 'Asked not to call' }),
]);
const STATE_LABELS = Object.freeze(Object.fromEntries(CONTACT_STATES.map((state) => [state.id, state.label])));

function stateIdOf(contact) {
  if (contact.doNotCall) return 'stop';
  return contact.paused ? 'paused' : 'on';
}

const callsOf = (bill) => (Array.isArray(bill.calls) ? bill.calls : []);

// The latest day with something on a buyer's bills: a bill, a call or a payment. Null for a buyer with no bill.
function lastActivityOf(own) {
  const days = own.flatMap((bill) => [bill.billDate, bill.paidDate, ...callsOf(bill).map((call) => call.date)]).filter(Boolean);
  return days.length ? days.reduce((latest, day) => (day > latest ? day : latest)) : null;
}

/**
 * One row for each contact, sorted by name: the bill count, the unpaid total, the call state and the last activity.
 * With a day, two flags for the owner too: a bill past 45 days, and an open promise.
 */
export function contactRows(contacts, bills, today = null) {
  return contacts
    .map((contact) => {
      const own = bills.filter((bill) => bill.contactId === contact.id);
      const unpaid = own.filter((bill) => !bill.paid);
      const stateId = stateIdOf(contact);
      return {
        id: contact.id, name: contact.name, business: contact.business, city: contact.city, language: contact.language,
        bills: own.length,
        due: unpaid.reduce((sum, bill) => sum + bill.amount, 0),
        state: STATE_LABELS[stateId],
        stateId,
        mayCall: stateId === 'on',
        lastActivity: lastActivityOf(own),
        pastLimit: today !== null && unpaid.some((bill) => daysBetween(bill.billDate, today) > LEGAL_DAYS),
        openPromise: today !== null && unpaid.some((bill) => !bill.disputed && Boolean(bill.promisedDate) && bill.promisedDate >= today),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The buyers that pass the language, call-state and month filters and the search. 'all' or '' lets every buyer through. */
export function filterContacts(rows, { language = 'all', state = 'all', period = 'all', search = '' }, today) {
  const words = String(search).trim().toLowerCase();
  return rows.filter((row) => (language === 'all' || row.language === language)
    && (state === 'all' || row.stateId === state)
    && (period === 'all' || periodOf(row.lastActivity, today) === period)
    && (!words || [row.name, row.business, row.city].some((field) => String(field ?? '').toLowerCase().includes(words))));
}

/**
 * One buyer for the sheet on Contacts: the row's totals, the amount paid, the number of calls, and one item for each
 * bill with its status, its age in days and its last call. Null when there is no such contact.
 */
export function contactDetail(contactId, contacts, bills, today) {
  const contact = contacts.find((c) => c.id === contactId);
  if (!contact) return null;
  const own = bills.filter((bill) => bill.contactId === contactId);
  return {
    ...contactRows([contact], own, today)[0],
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
