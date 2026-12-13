// The audit table (src/audit.js): one row per call, with how sure KaasuPesu can be of what it captured, the whole
// transcript, a one-line description of the summary, and every field the call saved, by its name in the data.
//
// The seed bills hold no calls, so the "existing calls" here are made the way the screen makes them: the real call
// engine (src/flows.js) replays the demo's own replies, the record is built as public/app.js builds it, and every
// bill goes through the store (src/store.js) and back, so each fixture has the shape that saved data holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { auditCalls, auditTotals, speechScore, nextOwnerNote } from '../src/audit.js';
import {
  TODAY, OWNER, OWNER_SCRIPT, CONTACTS, BILLS, SAMPLE_REPLIES, SAMPLE_STOP_REPLIES, SAMPLE_YES_NO, INTENT_LABELS,
} from '../src/lines.js';
import { startCall, callStep, summarizeCall, applyCallOutcome } from '../src/flows.js';
import { toSaved, fromSaved } from '../src/store.js';

const deepFreeze = (value) => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
};

const contact = (id) => CONTACTS.find((c) => c.id === id);
const seedBill = (id) => BILLS.find((b) => b.id === id);
// The bill the scripted owner note makes (src/flows.js makes it the same way).
const RAMESH_BILL = {
  id: 'b-ramesh-2026-10-12', contactId: 'ramesh', amount: 40000, billDate: '2026-10-12', promisedDate: null,
  paid: false, disputed: false, language: 'hi', calls: [], paidDate: null, paidSource: null, promises: [],
  complaint: null, invoiceNo: null,
};

const reply = (text, at, score = null) => ({ kind: 'reply', text, at, score });
const silence = (at) => ({ kind: 'silence', at });

// One call, as public/app.js runs it: the opening lines at 0 s, each buyer reply as a turn, a silence as
// "(no answer)", and KaasuPesu's lines after each input; then the record, and the bill with the record added.
// ownerNote: what the owner said to start the call (the typed scripted demo says the note, then "Aamaa").
function makeCall(bill, buyer, inputs, { time = '20 Nov, 3:04 pm', date = TODAY, auto = false, source = 'text', ownerNote = [] } = {}) {
  const ctx = { bill, contact: buyer, owner: OWNER, today: date };
  const opening = startCall(ctx);
  let { state } = opening;
  let turns = opening.replies.map((line) => ({ who: 'agent', line, at: 0 }));
  for (const input of inputs) {
    assert.ok(!state.ended, 'the screen takes no reply after the call ends');
    const heard = input.kind === 'reply' ? [{ who: 'buyer', text: input.text, at: input.at, source, score: input.score }] : [];
    const step = callStep(state, input, ctx);
    state = step.state;
    const silent = input.kind === 'silence' ? [{ who: 'buyer', text: '(no answer)', at: input.at, silent: true }] : [];
    turns = [...turns, ...heard, ...silent, ...step.replies.map((line) => ({ who: 'agent', line, at: input.at }))];
  }
  assert.ok(state.ended, 'a fixture call must end');
  const record = {
    time, turns, summary: summarizeCall(state, ctx),
    date, outcome: state.outcome ?? 'unclear', promisedDate: state.promisedDate ?? null, auto, ownerNote,
  };
  return applyCallOutcome(bill, state, record);
}

// Saved and loaded again, so a fixture holds only what storage keeps.
function stored(bills) {
  const loaded = fromSaved(JSON.stringify(toSaved({ today: TODAY, bills, contacts: CONTACTS, settings: {} })), { today: TODAY });
  assert.ok(loaded.ok, loaded.reason);
  return deepFreeze(loaded.data.bills);
}

const audit = (bills) => auditCalls({ bills: stored(bills), contacts: CONTACTS });
const onlyRow = (bills) => {
  const rows = audit(bills);
  assert.equal(rows.length, 1);
  return rows[0];
};
const fieldsOf = (row) => Object.fromEntries(row.fields);
const turnKeys = (row) => row.turns.map((turn) => (turn.who === 'agent' ? turn.line.key : `buyer: ${turn.text}`));

// --- The three demo buyers -----------------------------------------------------------------------------------

const SCRIPT_NOTE = [{ text: OWNER_SCRIPT, source: 'text', score: null }, { text: 'Aamaa', source: 'text', score: null }];
const SCRIPTED = () => makeCall(RAMESH_BILL, contact('ramesh'), [reply('30 tareekh tak kar denge', 10), reply('haan, bhej do', 15)],
  { ownerNote: SCRIPT_NOTE });

test('with no calls, the audit table is empty and the totals are zero', () => {
  const rows = auditCalls({ bills: deepFreeze(structuredClone(BILLS)), contacts: CONTACTS });
  assert.deepEqual(rows, []);
  assert.deepEqual(auditTotals(rows), { calls: 0, high: 0, medium: 0, low: 0 });
});

test('the scripted demo call: Ramesh promises 30 November, the bill is sent, and confidence is high', () => {
  const row = onlyRow([SCRIPTED()]);
  assert.equal(row.billId, 'b-ramesh-2026-10-12');
  assert.equal(row.callIndex, 0);
  assert.equal(row.buyer, 'Ramesh, Sharma Garments');
  assert.equal(row.time, '20 Nov, 3:04 pm');
  assert.equal(row.date, TODAY);
  assert.equal(row.auto, false);
  assert.equal(row.language, 'Hindi');
  assert.equal(row.outcome, 'promised');
  assert.equal(row.outcomeLabel, 'Promised');
  assert.equal(row.billSent, true);
  assert.deepEqual(row.counts, { replies: 2, silences: 0, reAsks: 0 });
  assert.deepEqual(row.confidence, { level: 'high', reasons: ['Clear on the first ask'] });
  assert.deepEqual(row.missing, []);
  assert.equal(row.description, 'Promised to pay by 30 November. The bill went on WhatsApp.');
});

test('the whole transcript is kept, in order, with nothing cut', () => {
  const bill = SCRIPTED();
  const row = onlyRow([bill]);
  assert.deepEqual(row.turns, stored([bill])[0].calls[0].turns);
  assert.deepEqual(turnKeys(row), [
    'greeting', 'askDate', 'buyer: 30 tareekh tak kar denge', 'confirmPromise', 'offerBill',
    'buyer: haan, bhej do', 'billSent', 'thanks',
  ]);
});

test('every field the call saved is listed by its name in the call record, as stored', () => {
  const row = onlyRow([SCRIPTED()]);
  assert.deepEqual(row.fields.map(([name]) => name), [
    'time', 'date', 'auto', 'outcome', 'promisedDate', 'summary.intent', 'summary.detail', 'summary.tone',
    'summary.nextStep', 'summary.keyMoment', 'summary.voiceNote', 'turns', 'ownerNote',
  ]);
  assert.deepEqual(fieldsOf(row), {
    time: '20 Nov, 3:04 pm',
    date: '2026-11-20',
    auto: 'false',
    outcome: 'promised',
    promisedDate: '2026-11-30',
    'summary.intent': 'promised',
    'summary.detail': '30 November',
    'summary.tone': 'calm',
    'summary.nextStep': 'November 30-ku apram payment varalainna, thirumba call.',
    'summary.keyMoment': 'Promise at 0:10',
    'summary.voiceNote': 'Ramesh sir November 30-kulla pay pannidrennu sonnaru. Bill-um link-um WhatsApp-la anuppitten.',
    turns: '8 turns',
    ownerNote: '2 messages',
  });
});

test("Priya's call is in Tamil, opens with her missed promise, and a no to the bill is captured", () => {
  const row = onlyRow([makeCall(seedBill('b-priya'), contact('priya'), [reply('30-ku kudukkuren', 9), reply('vendaam', 14)])]);
  assert.equal(row.buyer, 'Priya, Kovai Stores');
  assert.equal(row.language, 'Tamil');
  assert.equal(turnKeys(row)[1], 'missedPromise');
  assert.equal(row.billSent, false);
  assert.equal(row.confidence.level, 'high');
  assert.equal(row.description, 'Promised to pay by 30 November. No bill was sent.');
});

test("John's call is in English, has the MSME law line, and keeps the buyer's own words as the dispute reason", () => {
  const row = onlyRow([makeCall(seedBill('b-john'), contact('john'), [reply('The goods were damaged', 12)])]);
  assert.equal(row.language, 'English');
  assert.equal(turnKeys(row)[1], 'legal');
  assert.equal(row.outcome, 'dispute');
  assert.equal(fieldsOf(row)['summary.detail'], 'The goods were damaged');
  assert.deepEqual(row.confidence, { level: 'high', reasons: ['Clear on the first ask'] });
  assert.equal(row.description, 'Disputes the bill: "The goods were damaged".');
});

// --- Every sample reply on the buyer's phone, in all three languages -----------------------------------------

const SAMPLE_INTENTS = ['promised', 'vague', 'paid', 'dispute', 'call_later', 'wrong_person'];
// What the buyer says next, when KaasuPesu asks a second question.
const SECOND_REPLY = {
  promised: (lang) => [SAMPLE_YES_NO[lang][0]],
  vague: (lang, first) => [first],
  paid: () => ['UTR 4471'],
  dispute: () => [],
  call_later: () => ['6 pm'],
  wrong_person: () => ['Suresh ji'],
  stop_calling: () => [],
};
const EXPECTED = {
  promised: { detail: '30 November', level: 'high', description: 'Promised to pay by 30 November. The bill went on WhatsApp.' },
  vague: { detail: '', level: 'medium', description: 'Gave no date, even when asked again.' },
  paid: { detail: 'UTR 4471', level: 'high', description: 'Says the bill is paid. Reference: UTR 4471.' },
  dispute: { level: 'high' },
  call_later: { detail: '6 pm', level: 'high', description: 'Asked for a call back: 6 pm.' },
  wrong_person: { detail: 'Suresh ji', level: 'high', description: 'Does not handle payments. Pointed to: Suresh ji.' },
  stop_calling: { level: 'high', description: 'Asked not to be called again.' },
};

test('every sample reply in Hindi, Tamil and English gives the expected outcome, confidence and captured detail', () => {
  const cases = ['hi', 'ta', 'en'].flatMap((lang) => [
    ...SAMPLE_REPLIES[lang].map((text, i) => ({ lang, intent: SAMPLE_INTENTS[i], text })),
    { lang, intent: 'stop_calling', text: SAMPLE_STOP_REPLIES[lang][0] },
  ]);
  assert.equal(cases.length, 21);
  const bills = cases.map(({ lang, intent, text }) => makeCall(
    { ...RAMESH_BILL, id: `b-${lang}-${intent}`, language: lang },
    contact('ramesh'),
    [reply(text, 10), ...SECOND_REPLY[intent](lang, text).map((next) => reply(next, 20))],
  ));
  const rows = audit(bills);
  assert.equal(rows.length, 21);
  rows.forEach((row, i) => {
    const { lang, intent, text } = cases[i];
    const want = EXPECTED[intent];
    const label = `${lang} ${intent}: "${text}"`;
    assert.equal(row.outcome, intent, label);
    assert.equal(row.outcomeLabel, INTENT_LABELS[intent], label);
    assert.equal(row.language, { hi: 'Hindi', ta: 'Tamil', en: 'English' }[lang], label);
    assert.equal(row.confidence.level, want.level, label);
    assert.deepEqual(row.missing, [], label);
    // A dispute and a "don't call me" keep the buyer's own words.
    assert.equal(fieldsOf(row)['summary.detail'], want.detail ?? text, label);
    assert.equal(row.description, want.description ?? `Disputes the bill: "${text}".`, label);
  });
});

test('a vague answer twice is medium: KaasuPesu had to ask again', () => {
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [reply('agle hafte dekhte hain', 8), reply('agle hafte dekhte hain', 16)])]);
  assert.deepEqual(row.counts, { replies: 2, silences: 0, reAsks: 1 });
  assert.deepEqual(row.confidence, { level: 'medium', reasons: ['Asked again 1 time'] });
});

// --- Calls that go wrong ----------------------------------------------------------------------------------

test('two silences: confidence is low, no reply is counted, and both silences stay in the transcript', () => {
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [silence(8), silence(16)])]);
  assert.equal(row.outcome, 'unclear');
  assert.deepEqual(row.counts, { replies: 0, silences: 2, reAsks: 1 });
  assert.deepEqual(row.confidence, { level: 'low', reasons: ['Asked again 1 time', '2 silences', 'No clear answer'] });
  assert.equal(row.description, 'No answer.');
  assert.deepEqual(turnKeys(row), ['greeting', 'askDate', 'buyer: (no answer)', 'notCaught', 'buyer: (no answer)', 'callBackLater']);
});

test('two unclear replies: confidence is low', () => {
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [reply('xyz', 5), reply('abc', 9)])]);
  assert.deepEqual(row.counts, { replies: 2, silences: 0, reAsks: 1 });
  assert.deepEqual(row.confidence, { level: 'low', reasons: ['Asked again 1 time', 'No clear answer'] });
  assert.equal(row.description, 'No clear answer.');
});

test('a promise after one unclear reply is medium, not high', () => {
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [reply('hmm', 5), reply('30 tareekh tak kar denge', 11), reply('nahi', 16)])]);
  assert.equal(row.outcome, 'promised');
  assert.deepEqual(row.confidence, { level: 'medium', reasons: ['Asked again 1 time'] });
  assert.equal(row.description, 'Promised to pay by 30 November. No bill was sent.');
});

test('"paid" with no reference is medium, and the reference is listed as missing', () => {
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [reply('payment kal hi kar diya', 6), silence(14), silence(22)])]);
  assert.equal(row.outcome, 'paid');
  assert.deepEqual(row.missing, ['payment reference']);
  assert.deepEqual(row.counts, { replies: 1, silences: 2, reAsks: 1 });
  assert.deepEqual(row.confidence, { level: 'medium', reasons: ['Asked again 1 time', '2 silences', 'No payment reference'] });
  assert.equal(row.description, 'Says the bill is paid. Gave no reference.');
});

test('"don\'t call me again" after a promise keeps the promised date, and that is not a gap', () => {
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [reply('30 tareekh tak kar denge', 10), reply('mujhe dobara call mat karna', 15)])]);
  assert.equal(row.outcome, 'stop_calling');
  assert.equal(fieldsOf(row).promisedDate, '2026-11-30');
  assert.deepEqual(row.missing, []);
  assert.equal(row.confidence.level, 'high');
  assert.equal(row.description, 'Asked not to be called again. Had promised to pay by 30 November.');
});

test('silences and unclear replies mixed: the call ends on an unclear reply, so it is "No clear answer", not "No answer"', () => {
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [silence(5), reply('xyz', 10), silence(15), reply('abc', 20)])]);
  assert.equal(row.outcome, 'unclear');
  assert.deepEqual(row.counts, { replies: 2, silences: 2, reAsks: 3 });
  assert.deepEqual(row.confidence, { level: 'low', reasons: ['Asked again 3 times', '2 silences', 'No clear answer'] });
  assert.equal(row.description, 'No clear answer.');
});

test('an unclear reply, then two silences: the call ends on silence, so it is "No answer"', () => {
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [reply('xyz', 5), silence(10), silence(15)])]);
  assert.deepEqual(row.confidence, { level: 'low', reasons: ['Asked again 2 times', '2 silences', 'No clear answer'] });
  assert.equal(row.description, 'No answer.');
});

test('"call me later" or "not me" with no answer to the next question is medium, and the gap is named', () => {
  const later = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [reply('meeting mein hoon, shaam ko call karo', 6), silence(12), silence(18)])]);
  assert.equal(later.outcome, 'call_later');
  assert.deepEqual(later.missing, ['call-back time']);
  assert.deepEqual(later.confidence, { level: 'medium', reasons: ['Asked again 1 time', '2 silences', 'No call-back time'] });
  assert.equal(later.description, 'Asked for a call back, with no time.');

  const notMe = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [reply('main accounts mein nahi hoon', 6), silence(12), silence(18)])]);
  assert.equal(notMe.outcome, 'wrong_person');
  assert.deepEqual(notMe.missing, ['payment contact']);
  assert.equal(notMe.confidence.level, 'medium');
  assert.equal(notMe.description, 'Does not handle payments. Named no one else.');
});

test('a clear promise, then silence at the bill offer, is medium: KaasuPesu had to ask again, and no bill went', () => {
  // A choice, kept simple on purpose: every re-ask counts, wherever it comes in the call.
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [reply('30 tareekh tak kar denge', 10), silence(16), silence(22)])]);
  assert.equal(row.outcome, 'promised');
  assert.equal(row.billSent, false);
  assert.deepEqual(row.missing, []);
  assert.deepEqual(row.confidence, { level: 'medium', reasons: ['Asked again 1 time', '2 silences'] });
  assert.equal(row.description, 'Promised to pay by 30 November. No bill was sent.');
});

test('an empty detail is a gap even with no re-ask: empty text, only spaces, or null', () => {
  const [bill] = stored([makeCall(RAMESH_BILL, contact('ramesh'), [reply('payment kal hi kar diya', 6), reply('UTR 4471', 12)])]);
  for (const detail of ['', '   ', null]) {
    const record = { ...bill.calls[0], summary: { ...bill.calls[0].summary, detail } };
    const [row] = auditCalls({ bills: [{ ...bill, calls: [record] }], contacts: CONTACTS });
    assert.deepEqual(row.missing, ['payment reference'], JSON.stringify(detail));
    assert.deepEqual(row.confidence, { level: 'medium', reasons: ['Clear on the first ask', 'No payment reference'] }, JSON.stringify(detail));
  }
});

test('the call language comes from what KaasuPesu said, so chasing the bill again in Tamil leaves the old call in Hindi', () => {
  const [bill] = stored([SCRIPTED()]);
  const row = onlyRow([{ ...bill, language: 'ta' }]);
  assert.equal(row.language, 'Hindi');
});

test('a reply heard by voice gets the same level as a typed one, and the transcript keeps how it was heard', () => {
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [reply('30 tareekh tak kar denge', 10), reply('haan, bhej do', 15)], { source: 'speech' })]);
  assert.equal(row.confidence.level, 'high');
  assert.deepEqual(row.turns.filter((turn) => turn.who === 'buyer').map((turn) => turn.source), ['speech', 'speech']);
});

// --- More than one call -----------------------------------------------------------------------------------

test('calls are listed bill by bill, each in the order it happened, and an automatic follow-up is marked', () => {
  const first = makeCall(RAMESH_BILL, contact('ramesh'), [reply('30 tareekh tak kar denge', 10), reply('nahi', 15)]);
  const followUp = makeCall(first, contact('ramesh'), [reply('payment kal hi kar diya', 7), reply('UTR 4471', 12)],
    { time: '1 Dec, 10:00 am', date: '2026-12-01', auto: true });
  const john = makeCall(seedBill('b-john'), contact('john'), [reply('The goods were damaged', 12)]);
  const rows = audit([john, followUp]);
  assert.deepEqual(rows.map((row) => [row.billId, row.callIndex, row.outcome, row.auto]), [
    ['b-john', 0, 'dispute', false],
    ['b-ramesh-2026-10-12', 0, 'promised', false],
    ['b-ramesh-2026-10-12', 1, 'paid', true],
  ]);
  assert.equal(rows[2].date, '2026-12-01');
  assert.equal(fieldsOf(rows[2]).auto, 'true');
});

test('a call record from before Round 3, with no outcome or date, takes its outcome from the summary', () => {
  const bill = SCRIPTED();
  const old = { ...bill, calls: bill.calls.map(({ outcome, date, promisedDate, auto, ...rest }) => rest) };
  const row = onlyRow([old]);
  assert.equal(row.outcome, 'promised');
  assert.equal(row.date, null);
  assert.equal(fieldsOf(row).outcome, 'null');
  assert.equal(fieldsOf(row).date, 'null');
  assert.equal(row.confidence.level, 'high');
});

test('the totals count the calls at each confidence level', () => {
  const rows = audit([
    SCRIPTED(),
    makeCall(seedBill('b-priya'), contact('priya'), [reply('adutha vaaram paakalam', 8), reply('adutha vaaram paakalam', 16)]),
    makeCall(seedBill('b-john'), contact('john'), [silence(8), silence(16)]),
  ]);
  assert.deepEqual(auditTotals(rows), { calls: 3, high: 1, medium: 1, low: 1 });
});

// --- The speech score and the owner's note --------------------------------------------------------------

test('the speech score is the lowest score the recognizer gave, to two places; 0, no value or a value out of range is no score', () => {
  assert.equal(speechScore([0.91, 0.62345]), 0.62);
  assert.equal(speechScore([0, 0.8]), 0.8);
  assert.equal(speechScore([1]), 1);
  assert.equal(speechScore([0.004]), null, 'a score that rounds to 0.00 is no score');
  assert.equal(speechScore([]), null);
  assert.equal(speechScore([0, Number.NaN, undefined, null, 1.2, -0.1, '0.5']), null);
  assert.equal(speechScore('0.5'), null);
});

test('a reply heard with a score keeps it in the transcript, the row shows the lowest, and the level stays the same', () => {
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'),
    [reply('30 tareekh tak kar denge', 10, 0.91), reply('haan, bhej do', 15, 0.48)], { source: 'speech' })]);
  assert.deepEqual(row.turns.filter((turn) => turn.who === 'buyer').map((turn) => turn.score), [0.91, 0.48]);
  assert.equal(row.speechScore, 0.48);
  assert.equal(row.confidence.level, 'high');
});

test('typed replies and silences have no speech score', () => {
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [silence(5), reply('30 tareekh tak kar denge', 10), reply('nahi', 15)])]);
  assert.deepEqual(row.turns.filter((turn) => turn.who === 'buyer').map((turn) => turn.score), [null, null, null]);
  assert.equal(row.speechScore, null);
});

test("the owner's note that started the call comes with it; an automatic follow-up and an old record have none", () => {
  const first = SCRIPTED();
  const followUp = makeCall(first, contact('ramesh'), [reply('payment kal hi kar diya', 7), reply('UTR 4471', 12)],
    { date: '2026-12-01', auto: true });
  const rows = audit([followUp]);
  assert.deepEqual(rows[0].ownerNote, SCRIPT_NOTE);
  assert.deepEqual(rows[1].ownerNote, []);
  assert.equal(fieldsOf(rows[1]).ownerNote, '0 messages');
  const old = { ...first, calls: first.calls.map(({ ownerNote, ...rest }) => rest) };
  assert.deepEqual(onlyRow([old]).ownerNote, []);
});

test("a spoken owner message keeps its speech score in the owner's note", () => {
  const note = [{ text: OWNER_SCRIPT, source: 'speech', score: 0.77 }, { text: 'Aamaa', source: 'speech', score: null }];
  const row = onlyRow([makeCall(RAMESH_BILL, contact('ramesh'), [reply('30 tareekh tak kar denge', 10), reply('nahi', 15)], { ownerNote: note })]);
  assert.deepEqual(row.ownerNote, note);
});

test("a message starts a new owner's note when the owner flow is idle or ready, and joins the open note at any other step", () => {
  const first = { text: OWNER_SCRIPT, source: 'speech', score: 0.8 };
  const yes = { text: 'Aamaa', source: 'text', score: null };
  const note = deepFreeze([first]);
  assert.deepEqual(nextOwnerNote(note, 'confirming', yes), [first, yes]);
  assert.deepEqual(nextOwnerNote(note, 'choosingAmount', yes), [first, yes]);
  assert.deepEqual(nextOwnerNote(note, 'idle', yes), [yes]);
  assert.deepEqual(nextOwnerNote(note, 'ready', yes), [yes]);
  assert.deepEqual(note, [first]);
});

// --- Safety -----------------------------------------------------------------------------------------------

test('the audit changes nothing it is given', () => {
  const bills = stored([SCRIPTED()]);
  const before = structuredClone(bills);
  auditCalls({ bills, contacts: deepFreeze(structuredClone(CONTACTS)) });
  assert.deepEqual(bills, before);
});

test('anything but a list of bills and a list of contacts is refused', () => {
  assert.throws(() => auditCalls(), TypeError);
  assert.throws(() => auditCalls({ bills: null, contacts: CONTACTS }), TypeError);
  assert.throws(() => auditCalls({ bills: [], contacts: 'ramesh' }), TypeError);
});
