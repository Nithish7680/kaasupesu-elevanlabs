// Sample buyers for the demo. The owner adds them with "Load sample bills" on Settings, and "Reset demo" removes
// them. The seed stays as it is, so the scripted demo, its checks and the deck's facts about the prototype stay true.
// The sample calls are replayed through the call engine (startCall, callStep, summarizeCall), so each record has
// the same shape as a live call's and passes the saved-data checks. Pure: nothing here reads the clock or changes
// its arguments.
import { OWNER, SAMPLE_REPLIES, SAMPLE_YES_NO } from './lines.js';
import { startCall, callStep, summarizeCall, applyCallOutcome } from './flows.js';

const REPLY_GAP_SECONDS = 6; // between one buyer reply and the next, in a replayed call

function sampleContact(id, name, business, city, language, pronoun, callName, extra = {}) {
  return Object.freeze({
    id, name, business, city, language, phone: '', callName, ownerRef: callName, pronoun,
    aliases: Object.freeze([name.toLowerCase(), business.toLowerCase()]), paused: false, doNotCall: false, ...extra,
  });
}

export const SAMPLE_CONTACTS = Object.freeze([
  sampleContact('sample-karthik', 'Karthik', 'Karthik Traders', 'Madurai', 'ta', 'he', 'Karthik sir'),
  sampleContact('sample-anil', 'Anil', 'Anil Hosiery', 'Ludhiana', 'hi', 'he', 'Anil ji'),
  sampleContact('sample-meena', 'Meena', 'Meena Silks', 'Kanchipuram', 'ta', 'she', 'Meena madam'),
  sampleContact('sample-farida', 'Farida', 'Farida Boutique', 'Lucknow', 'hi', 'she', 'Farida ji'),
  sampleContact('sample-selvam', 'Selvam', 'Selvam Stores', 'Salem', 'ta', 'he', 'Selvam sir', { paused: true }),
  sampleContact('sample-gupta', 'Gupta', 'Gupta Fabrics', 'Jaipur', 'hi', 'he', 'Gupta ji'),
  sampleContact('sample-rahman', 'Rahman', 'Rahman Exports', 'Chennai', 'en', 'he', 'Mr Rahman'),
  sampleContact('sample-lakshmanan', 'Lakshmanan', 'Lakshmanan Textiles', 'Erode', 'ta', 'he', 'Lakshmanan sir'),
  sampleContact('sample-sunita', 'Sunita', 'Sunita Garments', 'Surat', 'hi', 'she', 'Sunita ji'),
  sampleContact('sample-david', 'David', 'David & Sons', 'Kochi', 'en', 'he', 'Mr David'),
  sampleContact('sample-abdul', 'Abdul', 'Abdul Footwear', 'Vellore', 'ta', 'he', 'Abdul sir'),
  sampleContact('sample-pooja', 'Pooja', 'Pooja Fashions', 'Indore', 'hi', 'she', 'Pooja ji'),
]);

function sampleBill(id, contactId, amount, billDate, invoiceNo, extra = {}) {
  return {
    id, contactId, amount, billDate, promisedDate: null, paid: false, disputed: false, language: null, calls: [],
    paidDate: null, paidSource: null, promises: [], complaint: null, invoiceNo, ...extra,
  };
}

// A finished call, replayed reply by reply: KaasuPesu's lines come from the engine, as in a live call.
function withCall(bill, { date, time, replies }) {
  const contact = SAMPLE_CONTACTS.find((c) => c.id === bill.contactId);
  const ctx = { bill, contact, owner: OWNER, today: date };
  const agentTurns = (lines, at) => lines.map((line) => ({ who: 'agent', line, at }));
  const opening = startCall(ctx);
  const end = replies.reduce((call, text, index) => {
    const at = (index + 1) * REPLY_GAP_SECONDS;
    const step = callStep(call.state, { kind: 'reply', text, at }, ctx);
    return { state: step.state, turns: [...call.turns, { who: 'buyer', text, at, source: 'text' }, ...agentTurns(step.replies, at)] };
  }, { state: opening.state, turns: agentTurns(opening.replies, 0) });
  const record = {
    time, turns: end.turns, summary: summarizeCall(end.state, ctx), date,
    outcome: end.state.outcome ?? 'unclear', promisedDate: end.state.promisedDate ?? null, auto: false, ownerNote: [],
  };
  return applyCallOutcome(bill, end.state, record);
}

export const SAMPLE_BILLS = Object.freeze([
  // Active calls: on 18 November, Karthik promised the 30th and said yes to the bill on WhatsApp.
  withCall(sampleBill('b-sample-karthik', 'sample-karthik', 26500, '2026-10-28', 'LF-2026/131'),
    { date: '2026-11-18', time: '18 Nov, 11:05 am', replies: [SAMPLE_REPLIES.ta[0], SAMPLE_YES_NO.ta[0]] }),
  // Unpaid: a new bill, not called yet. The first call to a buyer is the owner's.
  sampleBill('b-sample-anil', 'sample-anil', 12800, '2026-11-06', 'LF-2026/140'),
  // Unpaid: a promise of 14 November, missed, after the 45-day limit.
  sampleBill('b-sample-meena', 'sample-meena', 48000, '2026-09-25', 'LF-2026/102',
    { promisedDate: '2026-11-14', promises: [{ date: '2026-11-14', madeOn: null }] }),
  // Call back: on 19 November, Farida was in a meeting and asked for a call the next morning.
  withCall(sampleBill('b-sample-farida', 'sample-farida', 15000, '2026-10-15', 'LF-2026/125'),
    { date: '2026-11-19', time: '19 Nov, 4:40 pm', replies: [SAMPLE_REPLIES.hi[4], 'kal subah 11 baje'] }),
  // Paused: the owner paused calls to Selvam.
  sampleBill('b-sample-selvam', 'sample-selvam', 9600, '2026-10-30', 'LF-2026/134'),
  // Paid: marked paid by the owner, 42 and 56 days after the bill.
  sampleBill('b-sample-gupta', 'sample-gupta', 32000, '2026-10-01', 'LF-2026/108', { paid: true, paidDate: '2026-11-12', paidSource: 'owner' }),
  sampleBill('b-sample-rahman', 'sample-rahman', 21500, '2026-09-20', 'LF-2026/099', { paid: true, paidDate: '2026-11-15', paidSource: 'owner' }),
  // Unpaid: 53 days old, past the 45-day limit, and not called yet.
  sampleBill('b-sample-lakshmanan', 'sample-lakshmanan', 22400, '2026-09-28', 'LF-2026/101'),
  // Active calls: on 17 November, Sunita promised the 25th and said yes to the bill on WhatsApp.
  withCall(sampleBill('b-sample-sunita', 'sample-sunita', 31000, '2026-10-24', 'LF-2026/128'),
    { date: '2026-11-17', time: '17 Nov, 3:20 pm', replies: ['25 tareekh tak kar denge', SAMPLE_YES_NO.hi[0]] }),
  // Paid: on 28 October, David said the money had gone, and gave the reference. The buyer's word marks it paid.
  // This call and Abdul's are last month's, for the Audit tab's month filter.
  withCall(sampleBill('b-sample-david', 'sample-david', 14200, '2026-10-05', 'LF-2026/112'),
    { date: '2026-10-28', time: '28 Oct, 10:15 am', replies: [SAMPLE_REPLIES.en[2], 'NEFT, reference 4521'] }),
  // Unpaid: on 30 October, Abdul said the goods were not right. KaasuPesu does not call a disputed bill by itself.
  withCall(sampleBill('b-sample-abdul', 'sample-abdul', 19800, '2026-10-10', 'LF-2026/115'),
    { date: '2026-10-30', time: '30 Oct, 12:40 pm', replies: [SAMPLE_REPLIES.ta[3]] }),
  // Call back: on 19 November, Pooja was in a meeting and asked for a call two days later.
  withCall(sampleBill('b-sample-pooja', 'sample-pooja', 16500, '2026-10-22', 'LF-2026/127'),
    { date: '2026-11-19', time: '19 Nov, 6:05 pm', replies: [SAMPLE_REPLIES.hi[4], 'parson dopahar 2 baje'] }),
].map((bill) => Object.freeze(bill)));

export const SAMPLE_BILL_IDS = Object.freeze(SAMPLE_BILLS.map((bill) => bill.id));

/** True once every sample bill is in the state. */
export function hasSampleData(state) {
  return SAMPLE_BILL_IDS.every((id) => state.bills.some((bill) => bill.id === id));
}

/**
 * The state's contacts and bills, with the sample ones after them. One that is already there is not added again.
 * @param {{ bills: object[], contacts: object[] }} state
 * @returns {{ bills: object[], contacts: object[] }}
 */
export function addSampleData(state) {
  const contactIds = new Set(state.contacts.map((contact) => contact.id));
  const billIds = new Set(state.bills.map((bill) => bill.id));
  return {
    contacts: [...state.contacts, ...SAMPLE_CONTACTS.filter((contact) => !contactIds.has(contact.id))],
    bills: [...state.bills, ...SAMPLE_BILLS.filter((bill) => !billIds.has(bill.id))],
  };
}
