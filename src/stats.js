// The numbers on the Bills tab: what is outstanding, how fast bills are paid, and how many promises were kept.
// Pure: 'today' is an argument, because the demo's date moves, and nothing here changes its arguments. A field that
// old saved data lacks counts as empty.
import { addDays, daysBetween } from './parse.js';
import { LEGAL_DAYS } from './flows.js';

const ONE_DECIMAL = 10;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function requireDay(value, name) {
  const isRealDay = typeof value === 'string' && ISO_DAY.test(value)
    && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && addDays(value, 0) === value;
  if (!isRealDay) throw new TypeError(`${name} must be a real day written YYYY-MM-DD, not ${String(value)}`);
}

const amountOf = (bill) => (Number.isFinite(bill.amount) ? bill.amount : 0);
const callsOf = (bill) => (Array.isArray(bill.calls) ? bill.calls : []);
const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);

// A bill paid with no paid date cannot show that a promise was kept.
const isPaidBy = (bill, day) => Boolean(bill.paid && bill.paidDate) && bill.paidDate <= day;

// Every promise on the bill. An older bill holds its promise only in promisedDate, so that one counts too, once.
function promisesOf(bill) {
  const listed = Array.isArray(bill.promises) ? bill.promises : [];
  const isListed = listed.some((promise) => promise?.date === bill.promisedDate);
  return bill.promisedDate && !isListed ? [...listed, { date: bill.promisedDate, madeOn: null }] : listed;
}

function promiseState(promise, bill, today) {
  if (isPaidBy(bill, promise.date)) return 'kept';
  return promise.date < today ? 'missed' : 'open'; // the promised day itself is not late
}

function averageDaysToPay(paidBills) {
  const days = paidBills.filter((bill) => bill.paidDate).map((bill) => daysBetween(bill.billDate, bill.paidDate));
  if (days.length === 0) return null;
  return Math.round((sum(days) / days.length) * ONE_DECIMAL) / ONE_DECIMAL;
}

function promiseCounts(bills, today) {
  const states = bills.flatMap((bill) => promisesOf(bill).map((promise) => promiseState(promise, bill, today)));
  const count = (state) => states.filter((s) => s === state).length;
  return {
    promisesMade: states.length,
    promisesKept: count('kept'),
    promisesMissed: count('missed'),
    promisesOpen: count('open'),
  };
}

export function billStats(bills, today) {
  if (!Array.isArray(bills)) throw new TypeError('bills must be a list of bills');
  if (bills.some((bill) => !bill || typeof bill !== 'object')) throw new TypeError('each bill must be an object');
  requireDay(today, 'today');
  const paidBills = bills.filter((bill) => bill.paid);
  const unpaidBills = bills.filter((bill) => !bill.paid); // a disputed bill is still unpaid
  const calls = bills.flatMap(callsOf);
  return {
    bills: bills.length,
    unpaid: unpaidBills.length,
    outstanding: sum(unpaidBills.map(amountOf)),
    paid: paidBills.length,
    avgDaysToPay: averageDaysToPay(paidBills),
    ...promiseCounts(bills, today),
    pastLegal: unpaidBills.filter((bill) => daysBetween(bill.billDate, today) > LEGAL_DAYS).length,
    calls: calls.length,
    autoCalls: calls.filter((call) => call?.auto === true).length,
  };
}
