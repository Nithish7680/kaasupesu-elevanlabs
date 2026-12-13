// The Dashboard tab: the owner's numbers in one place. Pure: built from the state the screen already holds, with
// the modules that Bills uses, and it changes nothing. 'today' comes from the state, because the demo's date moves.
import { billStats } from './stats.js';
import { roiStats } from './roi.js';
import { dueFollowUps, followUpDue, mayCall } from './followups.js';
import { daysBetween } from './parse.js';
import { LEGAL_DAYS } from './flows.js';
import { BILL_GROUPS, billGroup, contactRows } from './groups.js';
import { OWNER, rupees, shortDate } from './lines.js';

// The age of an unpaid bill, in days from the bill date. The last two buckets are past the 45-day MSME limit.
export const AGE_BUCKETS = Object.freeze([
  Object.freeze({ id: '0-30', label: '0–30 days', from: 0, to: 30 }),
  Object.freeze({ id: '31-45', label: '31–45 days', from: 31, to: LEGAL_DAYS }),
  Object.freeze({ id: '46-60', label: '46–60 days', from: LEGAL_DAYS + 1, to: 60 }),
  Object.freeze({ id: '61+', label: 'Over 60 days', from: 61, to: Infinity }),
]);
const LIST_MAX = 5; // rows in "Promises due" and in "Top dues"

const total = (bills) => bills.reduce((sum, bill) => sum + bill.amount, 0);

/**
 * @param {{ bills: object[], contacts: object[], today: string, settings?: { borrowRatePercent?: number|null } }} state
 * @returns {{ kpis: object, groups: object[], aging: object[], promisesDue: object[], topDues: object[] }}
 */
export function ownerDashboard({ bills, contacts, today, settings }) {
  const stats = billStats(bills, today);
  const byId = new Map(contacts.map((contact) => [contact.id, contact]));
  const unpaid = bills.filter((bill) => !bill.paid);
  const ageOf = (bill) => daysBetween(bill.billDate, today);
  const inGroup = (id) => bills.filter((bill) => billGroup(bill, byId.get(bill.contactId), today) === id);
  return {
    kpis: {
      outstanding: stats.outstanding,
      pastLimit: total(unpaid.filter((bill) => ageOf(bill) > LEGAL_DAYS)),
      recovered: roiStats(bills, settings?.borrowRatePercent ?? null).recovered,
      avgDaysToPay: stats.avgDaysToPay,
      promisesKept: stats.promisesKept,
      promisesMade: stats.promisesMade,
      followUpsDue: dueFollowUps(bills, contacts, today).length,
    },
    groups: BILL_GROUPS.map(({ id, label }) => {
      const own = inGroup(id);
      return { id, label, count: own.length, amount: total(own) };
    }),
    aging: AGE_BUCKETS.map(({ id, label, from, to }) => {
      const own = unpaid.filter((bill) => ageOf(bill) >= from && ageOf(bill) <= to);
      return { id, label, count: own.length, amount: total(own), pastLimit: from > LEGAL_DAYS };
    }),
    promisesDue: unpaid
      .filter((bill) => !bill.disputed && bill.promisedDate && bill.promisedDate >= today)
      .sort((a, b) => a.promisedDate.localeCompare(b.promisedDate))
      .slice(0, LIST_MAX)
      .map((bill) => ({ billId: bill.id, contactId: bill.contactId, name: byId.get(bill.contactId)?.name ?? '', amount: bill.amount, date: bill.promisedDate })),
    topDues: contactRows(contacts, bills).filter((row) => row.due > 0).sort((a, b) => b.due - a.due).slice(0, LIST_MAX),
  };
}

// --- The brief at the top: a greeting, a good word, a headline and whom to call today ---------------

export const CALL_LIST_MAX = 3; // rows in "Whom to call today"; the headline counts them all
const DAY_MS = 86400000;

// The good word for the day, when GPT does not write one. Picked by the demo's date, so a run is the same each time.
export const GOOD_WORDS = Object.freeze([
  'Kaasu varum. One polite call at a time.',
  'You delivered good work. Your money must come home too.',
  'Every rupee you chase is a rupee you already earned.',
  'Steady calls, steady cash.',
  'A kind word today saves a long wait tomorrow.',
]);

const GREETINGS = Object.freeze({ morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening' });

// Before noon is morning, before 5 pm is afternoon, and the rest is evening. 'hour' is the clock's, 0 to 23.
export const partOfDay = (hour) => (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening');

// Most urgent first: a broken promise, then a buyer who asked for a call, then the law's limit, then the rest.
const REASONS = Object.freeze({
  missed_promise: (bill) => `Promise of ${shortDate(bill.promisedDate)} missed`,
  callback: () => 'Asked for a call back',
  legal_limit: () => 'Past the 45-day limit',
  no_date: () => 'No date given yet',
  first_call: () => 'Not called yet',
});
const REASON_ORDER = Object.keys(REASONS);

// The same reasons for GPT, with no digit in them, so GPT has no date or number to copy into its words.
const REASON_WORDS = Object.freeze({
  missed_promise: 'missed a promise',
  callback: 'asked for a call back',
  legal_limit: 'past the legal limit',
  no_date: 'gave no date yet',
  first_call: 'not called yet',
});

const isFirstCall = (bill) => (bill.calls ?? []).length === 0 && !bill.promisedDate && (bill.promises ?? []).length === 0;

// Why a bill needs a call today, or null. The same rules as the automatic follow-ups, plus the first call to a
// buyer, which is always the owner's to make.
function callReason(bill, contact, today) {
  if (!contact || bill.paid || !mayCall(contact, bill).ok) return null;
  const due = followUpDue(bill, contact, today);
  if (due) return due.reason;
  return isFirstCall(bill) ? 'first_call' : null;
}

function callRows(bills, byId, today) {
  return bills
    .map((bill) => ({ bill, contact: byId.get(bill.contactId) }))
    .map((row) => ({ ...row, reason: callReason(row.bill, row.contact, today) }))
    .filter((row) => row.reason)
    .sort((a, b) => REASON_ORDER.indexOf(a.reason) - REASON_ORDER.indexOf(b.reason) || b.bill.amount - a.bill.amount)
    .map(({ bill, contact, reason }) => ({
      billId: bill.id, contactId: contact.id, name: contact.name, business: contact.business, amount: bill.amount, reason,
      label: REASONS[reason](bill), pastLimit: daysBetween(bill.billDate, today) > LEGAL_DAYS,
    }));
}

const why = (row) => (row.pastLimit && row.reason !== 'legal_limit' ? `${row.label}, past 45 days` : row.label);
const whyInWords = (row) => (row.pastLimit && row.reason !== 'legal_limit' ? `${REASON_WORDS[row.reason]}, past the legal limit` : REASON_WORDS[row.reason]);
const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);

function ruleHeadline(rows, unpaid, today) {
  if (rows.length > 0) {
    const [first] = rows;
    const buyers = rows.length === 1 ? '1 buyer' : `${rows.length} buyers`;
    return `${buyers} to call today. Start with ${first.name}: ₹${rupees(first.amount)}, ${lowerFirst(why(first))}.`;
  }
  if (unpaid.length === 0) return 'Nothing is due today. Every bill is paid.';
  if (unpaid.some((bill) => bill.promisedDate && bill.promisedDate >= today)) return 'No calls today. KaasuPesu is waiting on the promises.';
  return 'No calls today. Nothing needs a call right now.';
}

// The facts GPT worded a brief from. A brief from GPT is shown only while its key matches the facts on screen.
export const briefKey = (facts) => JSON.stringify(facts);

/**
 * The brief at the top of the Dashboard, written by the rules. GPT may reword the good word and the headline from
 * 'facts'; the call list, the names and the amounts always come from here.
 * @param {{ bills: object[], contacts: object[], today: string }} state
 * @param {number} hour the clock's hour, 0 to 23
 */
export function ownerBrief({ bills, contacts, today }, hour) {
  const byId = new Map(contacts.map((contact) => [contact.id, contact]));
  const rows = callRows(bills, byId, today);
  const part = partOfDay(hour);
  const dayNumber = Math.floor(Date.parse(`${today}T00:00:00Z`) / DAY_MS);
  return {
    greeting: GREETINGS[part],
    goodWord: GOOD_WORDS[((dayNumber % GOOD_WORDS.length) + GOOD_WORDS.length) % GOOD_WORDS.length],
    headline: ruleHeadline(rows, bills.filter((bill) => !bill.paid), today),
    toCall: rows.length,
    calls: rows.slice(0, CALL_LIST_MAX),
    facts: {
      part, business: OWNER.business, toCall: rows.length,
      calls: rows.slice(0, CALL_LIST_MAX).map((row) => ({ name: row.name, reason: whyInWords(row) })),
    },
  };
}
