// The Audit tab: one row per call KaasuPesu made, so the owner (or a judge) can check what each call captured.
// Each row has how sure KaasuPesu can be of it (a level and its reasons, from rules anyone can check: no model gives
// a score, so no percentage is shown), the whole transcript, the owner's note that started the call, a one-line
// description of the summary, and every field of the saved call record by its name.
// Pure: no clock, no network, and no change to any argument. The descriptions are screen text, never spoken.
import { INTENT_LABELS, dayMonth } from './lines.js';
import { formatOffset } from './flows.js';

const LANGUAGE_NAMES = Object.freeze({ hi: 'Hindi', ta: 'Tamil', en: 'English' });
// KaasuPesu asks again after an unclear reply or a silence (notCaught) and after a vague answer (askDateAgain).
const RE_ASK_KEYS = Object.freeze(['notCaught', 'askDateAgain']);
// The detail each outcome needs, which summarizeCall (src/flows.js) keeps in summary.detail, named for the screen.
const NEEDED_DETAIL = Object.freeze({
  promised: 'promised date', paid: 'payment reference', call_later: 'call-back time',
  dispute: 'dispute reason', wrong_person: 'payment contact',
});
// The owner flow is at rest at these steps, so the owner's next message starts a new note.
const NOTE_START_STEPS = Object.freeze(['idle', 'ready']);

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const shown = (value) => (value === null || value === undefined ? 'null' : String(value));

const DESCRIPTIONS = Object.freeze({
  promised: ({ detail, billSent }) => `Promised to pay${detail ? ` by ${detail}` : ', with no date'}. `
    + (billSent ? 'The bill went on WhatsApp.' : 'No bill was sent.'),
  vague: () => 'Gave no date, even when asked again.',
  paid: ({ detail }) => (detail ? `Says the bill is paid. Reference: ${detail}.` : 'Says the bill is paid. Gave no reference.'),
  dispute: ({ detail }) => (detail ? `Disputes the bill: "${detail}".` : 'Disputes the bill.'),
  call_later: ({ detail }) => (detail ? `Asked for a call back: ${detail}.` : 'Asked for a call back, with no time.'),
  wrong_person: ({ detail }) => (detail ? `Does not handle payments. Pointed to: ${detail}.` : 'Does not handle payments. Named no one else.'),
  stop_calling: ({ promisedDate }) => `Asked not to be called again.${promisedDate ? ` Had promised to pay by ${dayMonth(promisedDate)}.` : ''}`,
  unclear: ({ endedOnSilence }) => (endedOnSilence ? 'No answer.' : 'No clear answer.'),
});

/**
 * The speech recognizer's score for one message: the lowest of its results, to two places. A 0 counts as no score,
 * because some browsers give 0 when they do not know; so do a missing value and one outside 0 to 1.
 * @param {unknown} confidences
 * @returns {number|null}
 */
export function speechScore(confidences) {
  if (!Array.isArray(confidences)) return null;
  const scores = confidences.filter((value) => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1);
  const lowest = scores.length ? Math.round(Math.min(...scores) * 100) / 100 : 0;
  return lowest > 0 ? lowest : null; // a score that rounds to 0.00 is no score too
}

/**
 * The owner's note with one more message: a new note when the owner flow is at rest, else the open note plus it.
 * @param {object[]} note @param {string} step the owner flow's step before this message @param {object} message
 * @returns {object[]}
 */
export function nextOwnerNote(note, step, message) {
  return NOTE_START_STEPS.includes(step) ? [message] : [...note, message];
}

function countTurns(turns) {
  const buyer = turns.filter((turn) => turn.who === 'buyer');
  return {
    replies: buyer.filter((turn) => !turn.silent).length,
    silences: buyer.filter((turn) => turn.silent).length,
    reAsks: turns.filter((turn) => turn.who === 'agent' && RE_ASK_KEYS.includes(turn.line?.key)).length,
  };
}

// low: no clear answer. medium: KaasuPesu had to ask again, or a detail the outcome needs is empty. high: neither.
function confidenceOf(outcome, counts, missing) {
  const reasons = [
    counts.reAsks ? `Asked again ${plural(counts.reAsks, 'time')}` : 'Clear on the first ask',
    ...(counts.silences ? [plural(counts.silences, 'silence')] : []),
    ...missing.map((detail) => `No ${detail}`),
    ...(outcome === 'unclear' ? ['No clear answer'] : []),
  ];
  if (outcome === 'unclear') return { level: 'low', reasons };
  return { level: counts.reAsks || missing.length ? 'medium' : 'high', reasons };
}

// Every field of the saved call record (src/store.js CALL_RECORD), by its name, as stored.
function fieldsOf(record) {
  const { summary } = record;
  return [
    ['time', shown(record.time)],
    ['date', shown(record.date)],
    ['auto', shown(record.auto)],
    ['outcome', shown(record.outcome)],
    ['promisedDate', shown(record.promisedDate)],
    ['summary.intent', shown(summary.intent)],
    ['summary.detail', shown(summary.detail)],
    ['summary.tone', shown(summary.tone)],
    ['summary.nextStep', shown(summary.nextStep)],
    ['summary.keyMoment', summary.keyMoment ? `${summary.keyMoment.label} at ${formatOffset(summary.keyMoment.at)}` : 'null'],
    ['summary.voiceNote', shown(summary.voiceNote?.text)],
    ['turns', plural(record.turns.length, 'turn')],
    ['ownerNote', plural((record.ownerNote ?? []).length, 'message')],
  ];
}

function auditRow(bill, contact, record, callIndex) {
  const { turns, summary } = record;
  const outcome = record.outcome ?? summary.intent; // a call saved before Round 3 has no outcome field
  const counts = countTurns(turns);
  const detail = typeof summary.detail === 'string' ? summary.detail.trim() : '';
  const missing = NEEDED_DETAIL[outcome] && !detail ? [NEEDED_DETAIL[outcome]] : [];
  const buyerTurns = turns.filter((turn) => turn.who === 'buyer');
  const billSent = turns.some((turn) => turn.who === 'agent' && turn.line?.key === 'billSent');
  // The language the call was made in: what KaasuPesu said, since chasing the bill again can change bill.language.
  const spoken = turns.find((turn) => turn.who === 'agent')?.line?.speak?.lang ?? '';
  return {
    billId: bill.id,
    callIndex,
    buyer: contact ? [contact.name, contact.business].filter(Boolean).join(', ') : bill.contactId,
    time: record.time,
    date: record.date ?? null,
    auto: Boolean(record.auto),
    language: LANGUAGE_NAMES[spoken.slice(0, 2)] ?? null,
    outcome,
    outcomeLabel: INTENT_LABELS[outcome] ?? outcome,
    billSent,
    counts,
    confidence: confidenceOf(outcome, counts, missing),
    missing,
    speechScore: speechScore(buyerTurns.map((turn) => turn.score)),
    description: DESCRIPTIONS[outcome]?.({
      detail, billSent, promisedDate: record.promisedDate ?? null, endedOnSilence: Boolean(buyerTurns.at(-1)?.silent),
    }) ?? '',
    fields: fieldsOf(record),
    turns,
    ownerNote: record.ownerNote ?? [],
  };
}

/**
 * One row per call, bill by bill, each bill's calls in the order they happened.
 * @param {{ bills: object[], contacts: object[] }} state
 * @returns {object[]}
 */
export function auditCalls({ bills, contacts } = {}) {
  if (!Array.isArray(bills) || !Array.isArray(contacts)) throw new TypeError('auditCalls needs a list of bills and a list of contacts');
  return bills.flatMap((bill) => {
    const contact = contacts.find((c) => c?.id === bill.contactId);
    return bill.calls.map((record, callIndex) => auditRow(bill, contact, record, callIndex));
  });
}

/** @param {object[]} rows @returns {{ calls: number, high: number, medium: number, low: number }} */
export function auditTotals(rows) {
  const count = (level) => rows.filter((row) => row.confidence.level === level).length;
  return { calls: rows.length, high: count('high'), medium: count('medium'), low: count('low') };
}
