// A complaint draft for the MSME ODR portal, built from the bill, the buyer, the calls, the promises and the interest.
// Pure: no network, no clock, no change to any argument. Nothing here files anything: the owner approves the draft
// on the screen, and filing stays the owner's own step.
//
// The phrases below are fixed English strings, never written by a model. They belong with the other fixed lines in
// src/lines.js; they sit here because this module was built without touching that file.
import { LEGAL_DAYS, legalLineApplies } from './flows.js';
import { addDays, daysBetween } from './parse.js';
import { dayMonth, INTENT_LABELS } from './lines.js';
import { interestDue, interestStart, isIsoDay } from './interest.js';

// "If that still fails" (Round 1, step 5): two calls, or a promise for a day after the limit that was then missed.
const FAILED_CALLS = 2;

const REASONS = Object.freeze({
  covered: 'MSME law covers the owner',
  notCovered: 'MSME law does not cover the owner',
  pastLimit: 'Past the 45-day limit',
  notPastLimit: 'Not past the 45-day limit yet',
  unpaid: 'Not paid',
  paid: 'Paid',
  undisputed: 'Not disputed',
  disputed: 'Disputed',
  calls: 'Two or more calls made',
  promiseMissed: 'A promise after the limit was missed',
  notFailed: 'Chasing has not failed yet',
});

// What the portal asks for that the app does not hold. From the task's list: the ODR portal's own form is unchecked.
const STILL_NEEDED = Object.freeze([
  "The supplier's Udyam registration number",
  "The buyer's GSTIN or PAN",
  "The buyer's full postal address",
  'A copy of each invoice',
  'A copy of the purchase order',
  'Proof of delivery',
]);

const TEXT = Object.freeze({
  title: 'Draft complaint for the MSME ODR portal',
  notice: "This is a draft prepared for the owner's approval. Nothing has been filed.",
  supplier: 'Supplier', buyer: 'Buyer', bill: 'Bill', invoiceNumber: 'Invoice number', amount: 'Amount', billDate: 'Bill date',
  dueBy: 'Payment due by (45 days from the bill date)', daysOld: 'Days since the bill',
  interestHeading: 'Interest under section 16 of the MSMED Act, 2006 (an estimate)',
  interestFrom: 'Interest from', interestDays: 'Days of interest',
  rateToday: 'Rate today', rateNote: 'a year (three times the RBI Bank Rate), compound with monthly rests',
  interestSoFar: 'Interest so far', total: 'Total claimed',
  noInterest: 'No interest yet: the bill is inside the 45-day limit.',
  rateUnknown: 'Interest is not worked out here: the bill is older than the RBI Bank Rate list in the app.',
  calls: 'Calls', noCalls: 'No calls recorded.', dateNotRecorded: 'Date not recorded', promisedFor: 'for',
  promises: 'Promises', noPromises: 'No promises recorded.', madeOn: 'made on', madeOnNotRecorded: 'day made not recorded',
  stillNeeded: 'Still needed before filing (the app does not hold these)',
  estimate: 'The interest is an estimate. The Micro and Small Enterprises Facilitation Council decides the final amount.',
});
const SIZE_WORDS = Object.freeze({ micro: 'micro enterprise', small: 'small enterprise', medium: 'medium enterprise' });
const KIND_WORDS = Object.freeze({ manufacturer: 'manufacturer', service: 'service provider', trader: 'trader' });

function checkParties({ bill, contact, owner, today }, needsContact) {
  if (!bill || typeof bill !== 'object') throw new Error('A complaint needs a bill.');
  if (needsContact && (!contact || typeof contact !== 'object')) throw new Error('A complaint needs the buyer (contact).');
  if (!owner || typeof owner !== 'object') throw new Error('A complaint needs the owner.');
  if (!isIsoDay(today)) throw new Error(`today must be an ISO day (YYYY-MM-DD), not ${String(today)}.`);
}

// Every promise, oldest first. Old bills have only promisedDate, so it joins the list when the list lacks it.
function promiseList(bill) {
  const listed = (bill.promises ?? []).map((p) => ({ date: p.date, madeOn: p.madeOn ?? null }));
  const latest = bill.promisedDate;
  return latest && !listed.some((p) => p.date === latest) ? [...listed, { date: latest, madeOn: null }] : listed;
}

// Round 2 records have no date, outcome or promisedDate; their outcome is in summary.intent.
const callEntry = (record) => ({
  date: record.date ?? null,
  outcome: record.outcome ?? record.summary?.intent ?? null,
  promisedDate: record.promisedDate ?? null,
});

function chasingReasons(bill, today) {
  const dueBy = addDays(bill.billDate, LEGAL_DAYS);
  const reasons = [
    ...((bill.calls ?? []).length >= FAILED_CALLS ? [REASONS.calls] : []),
    ...(promiseList(bill).some((p) => p.date > dueBy && p.date < today) ? [REASONS.promiseMissed] : []),
  ];
  return reasons.length ? { ok: true, reasons } : { ok: false, reasons: [REASONS.notFailed] };
}

export function complaintReady({ bill, contact, owner, today } = {}) {
  checkParties({ bill, contact, owner, today }, false);
  const start = interestStart(bill.billDate);
  // legalLineApplies on the first day past the limit answers "does the law cover this owner?" on its own.
  const check = (ok, yes, no) => ({ ok: Boolean(ok), reasons: [ok ? yes : no] }); // a missing field counts as no
  const checks = [
    check(legalLineApplies(bill, owner, start), REASONS.covered, REASONS.notCovered),
    check(today >= start, REASONS.pastLimit, REASONS.notPastLimit),
    check(!bill.paid, REASONS.unpaid, REASONS.paid),
    check(!bill.disputed, REASONS.undisputed, REASONS.disputed),
    chasingReasons(bill, today),
  ];
  const ready = checks.every((c) => c.ok);
  return { ready, reasons: checks.filter((c) => c.ok === ready).flatMap((c) => c.reasons) };
}

export function buildComplaint({ bill, contact, owner, today } = {}) {
  checkParties({ bill, contact, owner, today }, true);
  const interest = interestDue({ amount: bill.amount, billDate: bill.billDate, today });
  return {
    supplier: { business: owner.business, city: owner.city, size: owner.size, kind: owner.kind },
    buyer: { name: contact.name, business: contact.business, city: contact.city },
    bill: {
      amount: bill.amount, billDate: bill.billDate,
      daysOld: daysBetween(bill.billDate, today), dueBy: addDays(bill.billDate, LEGAL_DAYS),
      ...(bill.invoiceNo ? { invoiceNo: bill.invoiceNo } : {}), // only when the owner gave one
    },
    interest,
    calls: (bill.calls ?? []).map(callEntry), // kept in the order they were made: oldest first
    promises: promiseList(bill),
    total: interest.total,
    stillNeeded: [...STILL_NEEDED],
  };
}

// --- The draft as text ----------------------------------------------------------------------------

const fullDate = (iso) => `${dayMonth(iso)} ${iso.slice(0, 4)}`;
const money = (rupees) => `₹${Number(rupees).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const listOr = (items, empty) => (items.length ? items.map((item) => `- ${item}`) : [empty]);

function callLine({ date, outcome, promisedDate }) {
  const when = date ? fullDate(date) : TEXT.dateNotRecorded;
  const label = INTENT_LABELS[outcome] ?? outcome ?? INTENT_LABELS.unclear;
  return `${when}: ${label}${promisedDate ? `, ${TEXT.promisedFor} ${fullDate(promisedDate)}` : ''}`;
}

const promiseLine = ({ date, madeOn }) => `${fullDate(date)} (${madeOn ? `${TEXT.madeOn} ${fullDate(madeOn)}` : TEXT.madeOnNotRecorded})`;

function interestLines(interest) {
  if (!interest.applies) return [interest.rateKnown === false ? TEXT.rateUnknown : TEXT.noInterest];
  return [
    `${TEXT.interestFrom}: ${fullDate(interest.from)}`,
    `${TEXT.interestDays}: ${interest.days}`,
    `${TEXT.rateToday}: ${interest.yearlyRatePercent}% ${TEXT.rateNote}`,
    `${TEXT.interestSoFar}: ${money(interest.interest)}`,
  ];
}

export function complaintText(complaint) {
  const { supplier, buyer, bill, interest, calls, promises, total, stillNeeded } = complaint;
  const who = [SIZE_WORDS[supplier.size], KIND_WORDS[supplier.kind]].filter(Boolean).join(', ');
  return [
    TEXT.title, TEXT.notice, '',
    `${TEXT.supplier}: ${supplier.business}, ${supplier.city}${who ? ` (${who})` : ''}`,
    `${TEXT.buyer}: ${buyer.name}, ${buyer.business}, ${buyer.city}`, '',
    TEXT.bill,
    ...(bill.invoiceNo ? [`${TEXT.invoiceNumber}: ${bill.invoiceNo}`] : []),
    `${TEXT.amount}: ${money(bill.amount)}`,
    `${TEXT.billDate}: ${fullDate(bill.billDate)}`,
    `${TEXT.dueBy}: ${fullDate(bill.dueBy)}`,
    `${TEXT.daysOld}: ${bill.daysOld}`, '',
    TEXT.interestHeading, ...interestLines(interest),
    `${TEXT.total}: ${money(total)}`, '',
    TEXT.calls, ...listOr(calls.map(callLine), TEXT.noCalls), '',
    TEXT.promises, ...listOr(promises.map(promiseLine), TEXT.noPromises), '',
    TEXT.stillNeeded, ...listOr(stillNeeded, ''), '',
    TEXT.estimate, TEXT.notice,
  ].join('\n');
}
