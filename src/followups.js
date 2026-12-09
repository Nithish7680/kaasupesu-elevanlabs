// When KaasuPesu calls a buyer again by itself, and the one guard that every start of a call goes through.
// Pure: 'today' is always an argument, because the demo's date moves, and nothing here reads the clock or changes
// its arguments. A field that old saved data lacks counts as empty, and a call record with no date counts as having
// happened before every date.
import { addDays } from './parse.js';
import { LEGAL_DAYS } from './flows.js';

export const MAX_AUTO_CALLS = 3; // automatic calls for one bill, at most
export const RETRY_DAYS = 3; // days to wait after a reply with no date before calling again

const NEXT_DAY = 1;
const NO_DATE_OUTCOMES = Object.freeze(['vague', 'unclear', 'wrong_person']);
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function requireDay(value, name) {
  const isRealDay = typeof value === 'string' && ISO_DAY.test(value)
    && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && addDays(value, 0) === value;
  if (!isRealDay) throw new TypeError(`${name} must be a real day written YYYY-MM-DD, not ${String(value)}`);
}

function requireObject(value, name) {
  if (!value || typeof value !== 'object') throw new TypeError(`${name} must be an object`);
}

// In this order: what the bill says first, then the buyer's own wish, then the owner's pause.
const REFUSALS = Object.freeze([
  ['paid', (contact, bill) => bill.paid],
  ['disputed', (contact, bill) => bill.disputed],
  ['do_not_call', (contact) => contact.doNotCall],
  ['paused', (contact) => contact.paused],
]);

export function mayCall(contact, bill) {
  requireObject(contact, 'contact');
  requireObject(bill, 'bill');
  const refusal = REFUSALS.find(([, applies]) => applies(contact, bill));
  const reason = refusal ? refusal[0] : null;
  return { ok: reason === null, reason };
}

// --- The rules: each gives the first day it applies from, or null -------------------------------------

const callsOf = (bill) => (Array.isArray(bill.calls) ? bill.calls : []);
const isDatedAfter = (call, day) => Boolean(call.date) && call.date > day;
const hasCallOn = (calls, day) => calls.some((call) => call.date === day);
const hasPromise = (bill) => Boolean(bill.promisedDate) || (Array.isArray(bill.promises) && bill.promises.length > 0);

function missedPromiseFrom(bill, calls) {
  if (!bill.promisedDate || calls.some((call) => isDatedAfter(call, bill.promisedDate))) return null;
  return addDays(bill.promisedDate, NEXT_DAY);
}

// The last call is the record appended last. When it has no date, the day it waits for is not known: today.
function callbackFrom(bill, calls, today) {
  const last = calls.at(-1);
  if (last?.outcome !== 'call_later') return null;
  return last.date ? addDays(last.date, NEXT_DAY) : today;
}

function noDateFrom(bill, calls, today) {
  const last = calls.at(-1);
  if (!NO_DATE_OUTCOMES.includes(last?.outcome)) return null;
  return last.date ? addDays(last.date, RETRY_DAYS) : today;
}

// One call past the limit: a call dated on or after the first day past it means the limit was already chased.
function legalLimitFrom(bill, calls) {
  if (calls.length === 0) return null;
  const lastDayInLimit = addDays(bill.billDate, LEGAL_DAYS);
  if (calls.some((call) => isDatedAfter(call, lastDayInLimit))) return null;
  return addDays(lastDayInLimit, NEXT_DAY);
}

const RULES = Object.freeze([
  ['missed_promise', missedPromiseFrom],
  ['callback', callbackFrom],
  ['no_date', noDateFrom],
  ['legal_limit', legalLimitFrom],
]);

// The checks that no date changes. Returns the bill's calls when a follow-up can ever be due, else null.
function followUpCalls(bill, contact) {
  if (!mayCall(contact, bill).ok) return null;
  const calls = callsOf(bill);
  if (calls.length === 0 && !hasPromise(bill)) return null; // the first call to a buyer is the owner's
  const autoCalls = calls.filter((call) => call.auto === true).length;
  return autoCalls >= MAX_AUTO_CALLS ? null : calls;
}

// --- What the screen asks ----------------------------------------------------------------------------

export function followUpDue(bill, contact, today) {
  requireDay(today, 'today');
  const calls = followUpCalls(bill, contact);
  if (!calls || hasCallOn(calls, today)) return null; // one call a day for a bill
  for (const [reason, from] of RULES) {
    const since = from(bill, calls, today);
    if (since && since <= today) return { reason, since };
  }
  return null;
}

const bySince = (a, b) => (a.since < b.since ? -1 : a.since > b.since ? 1 : 0);

export function dueFollowUps(bills, contacts, today) {
  if (!Array.isArray(bills)) throw new TypeError('bills must be a list of bills');
  if (!Array.isArray(contacts)) throw new TypeError('contacts must be a list of contacts');
  requireDay(today, 'today');
  const contactById = new Map(contacts.filter(Boolean).map((contact) => [contact.id, contact]));
  const due = bills.flatMap((bill) => {
    requireObject(bill, 'each bill');
    const contact = contactById.get(bill.contactId);
    const found = contact ? followUpDue(bill, contact, today) : null;
    return found ? [{ bill, contact, ...found }] : [];
  });
  return due.sort(bySince); // a new list, sorted in place; the sort keeps the given order for equal days
}

const firstDayWithNoCall = (calls, day) => (
  hasCallOn(calls, day) ? firstDayWithNoCall(calls, addDays(day, NEXT_DAY)) : day
);

// The day followUpDue next says yes if nothing else happens, for a "Next call" label, or null.
export function nextFollowUpDate(bill, contact, today) {
  requireDay(today, 'today');
  const calls = followUpCalls(bill, contact);
  if (!calls) return null;
  const starts = RULES.map(([, from]) => from(bill, calls, today)).filter(Boolean);
  if (starts.length === 0) return null;
  const earliest = starts.reduce((a, b) => (a < b ? a : b));
  return firstDayWithNoCall(calls, earliest < today ? today : earliest);
}
