// The Dashboard tab: the owner's numbers in one place. Pure: built from the state the screen already holds, with
// the modules that Bills uses, and it changes nothing. 'today' comes from the state, because the demo's date moves.
import { billStats } from './stats.js';
import { roiStats } from './roi.js';
import { dueFollowUps } from './followups.js';
import { daysBetween } from './parse.js';
import { LEGAL_DAYS } from './flows.js';
import { BILL_GROUPS, billGroup, contactRows } from './groups.js';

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
