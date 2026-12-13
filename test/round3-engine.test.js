// Tests for the Round 3 engine work: the new data fields, the buyer's "don't call me again" (plan item 3), and the
// owner's spoken commands to mark a bill paid and to pause or resume calls (plan item 4).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  TODAY, OWNER, CONTACTS, BILLS, SAMPLE_REPLIES, SAMPLE_YES_NO, SAMPLE_STOP_REPLIES, INTENT_LABELS, VOICE_TONES,
} from '../src/lines.js';
import { INTENTS, classifyReply } from '../src/parse.js';
import { ownerStep, initialOwnerState, startCall, callStep, summarizeCall, applyCallOutcome } from '../src/flows.js';
import { buildClassifyRequest, validateClassification } from '../src/ai.js';
import { toSaved, fromSaved } from '../src/store.js';

const OWNER_NOTE = 'Delhi-la Sharma Garments kitta ₹40,000 baakki irukku. October 12 bill. Avanga accountant Ramesh-ku call pannu.';
const READ_BACK = 'Sharma Garments, ₹40,000, October 12 bill. Ramesh-ku Hindi-la call pannattuma?';
const STOP_LINE = "I'm sorry for the trouble. I'll let Lakshmi Fabrics know, and we won't call you again.";

const contact = (id, extra = {}) => ({ ...CONTACTS.find((c) => c.id === id), ...extra });
const seedBill = (id) => BILLS.find((b) => b.id === id);
const rameshBill = (extra = {}) => ({
  id: 'b-ramesh-2026-10-12', contactId: 'ramesh', amount: 40000, billDate: '2026-10-12', promisedDate: null,
  paid: false, disputed: false, language: 'hi', calls: [], paidDate: null, paidSource: null, promises: [], complaint: null,
  ...extra,
});
const priyaBill = (extra = {}) => ({ ...rameshBill(), id: 'b-priya-2026-11-05', contactId: 'priya', amount: 12000, billDate: '2026-11-05', language: null, ...extra });

const say = (text, source = 'text') => ({ kind: 'utterance', text, source });
const reply = (text, at = 0, classified = null) => ({ kind: 'reply', text, at, classified });
const glosses = (lines) => lines.map((line) => line.gloss);
const texts = (step) => step.replies.map((line) => line.text);
const keys = (step) => step.replies.map((line) => line.key);

function runOwner(inputs, { contacts = CONTACTS, bills = BILLS } = {}) {
  const ctx = { contacts, owner: OWNER, today: TODAY, bills };
  let state = initialOwnerState();
  const out = [];
  for (const input of inputs) {
    const step = ownerStep(state, input, ctx);
    state = step.state;
    out.push(step);
  }
  return { state, out };
}

function runCall(callBill, callContact, inputs) {
  const ctx = { bill: callBill, contact: callContact, owner: OWNER, today: TODAY };
  const opening = startCall(ctx);
  let { state } = opening;
  const out = [opening.replies];
  for (const input of inputs) {
    const step = callStep(state, input, ctx);
    state = step.state;
    out.push(step.replies);
  }
  return { state, out, ctx };
}

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

// --- 1. The new fields ------------------------------------------------------------------------------------

test('each seed bill has the Round 3 fields, and Priya keeps her 15 November promise in its list', () => {
  for (const bill of BILLS) {
    assert.deepEqual([bill.paidDate, bill.paidSource, bill.complaint], [null, null, null], bill.id);
  }
  assert.deepEqual(seedBill('b-priya').promises, [{ date: '2026-11-15', madeOn: null }]);
  assert.deepEqual(seedBill('b-john').promises, []);
  assert.ok(Object.isFrozen(seedBill('b-priya').promises), 'the seed list cannot be changed by mistake');
});

test('each seed contact can be called: not paused and not marked do-not-call', () => {
  for (const c of CONTACTS) assert.deepEqual([c.paused, c.doNotCall], [false, false], c.id);
});

test('the bill a confirmed note makes has the Round 3 fields, empty', () => {
  const { out } = runOwner([say(OWNER_NOTE), say('Aamaa')]);
  const { bill } = out[1].events.find((e) => e.type === 'billReady');
  assert.deepEqual(
    { paidDate: bill.paidDate, paidSource: bill.paidSource, promises: bill.promises, complaint: bill.complaint },
    { paidDate: null, paidSource: null, promises: [], complaint: null },
  );
});

test("a promise made on a call is added to the bill's promises, with the day of the call", () => {
  // Arrange
  const priya = deepFreeze(structuredClone(seedBill('b-priya')));
  const { state } = runCall(priya, contact('priya'), [reply('30-ku kudukkuren', 10), reply('seri, anuppunga', 15)]);

  // Act
  const updated = applyCallOutcome(priya, state, { time: '25 Nov, 3:42 pm', date: '2026-11-25' });

  // Assert
  assert.equal(updated.promisedDate, '2026-11-30');
  assert.deepEqual(updated.promises, [{ date: '2026-11-15', madeOn: null }, { date: '2026-11-30', madeOn: '2026-11-25' }]);
  assert.equal(priya.promises.length, 1);
});

test('a bill and a call record from before Round 3 still take a promise', () => {
  const oldBill = { id: 'b-ramesh', contactId: 'ramesh', amount: 40000, billDate: '2026-10-12', promisedDate: null, paid: false, disputed: false, calls: [] };
  const { state } = runCall(oldBill, contact('ramesh'), [reply('30 tareekh tak kar denge', 42), reply('haan', 50)]);
  const updated = applyCallOutcome(oldBill, state, { time: '20 Nov, 3:42 pm' });
  assert.deepEqual(updated.promises, [{ date: '2026-11-30', madeOn: null }]);
  assert.deepEqual([updated.paidDate, updated.paidSource], [null, null]);
  assert.equal(oldBill.promises, undefined);
});

test('a buyer who says they paid marks the bill paid, with the day of the call and the buyer as the source', () => {
  const { state } = runCall(rameshBill(), contact('ramesh'), [reply('payment kal hi kar diya', 9), reply('UTR 4521', 20)]);
  const dated = applyCallOutcome(rameshBill(), state, { time: '22 Nov, 3:42 pm', date: '2026-11-22' });
  assert.deepEqual([dated.paid, dated.paidDate, dated.paidSource, dated.promises], [true, '2026-11-22', 'buyer', []]);
  const undated = applyCallOutcome(rameshBill(), state, { time: '22 Nov, 3:42 pm' });
  assert.deepEqual([undated.paidDate, undated.paidSource], [null, 'buyer']);
});

test("a bill the owner already marked paid keeps the owner's date and source", () => {
  const ownerPaid = rameshBill({ paid: true, paidDate: '2026-11-21', paidSource: 'owner' });
  const { state } = runCall(ownerPaid, contact('ramesh'), [reply('payment kal hi kar diya', 9), reply('UTR 4521', 20)]);
  const updated = applyCallOutcome(ownerPaid, state, { time: '22 Nov', date: '2026-11-22' });
  assert.deepEqual([updated.paid, updated.paidDate, updated.paidSource], [true, '2026-11-21', 'owner']);
});

test('an outcome other than paid leaves the paid date and source empty', () => {
  const { state } = runCall(rameshBill(), contact('ramesh'), [reply('maal mein defect tha', 12)]);
  const updated = applyCallOutcome(rameshBill(), state, { time: '20 Nov', date: '2026-11-20' });
  assert.deepEqual([updated.paid, updated.paidDate, updated.paidSource, updated.disputed], [false, null, null, true]);
});

// --- 2. "Don't call me again" -------------------------------------------------------------------------------

const STOP_LINES = [
  "Please don't call me again", 'do not call this number again', 'stop calling me', 'No more calls, please',
  'Never call me again', "Don't call me.",
  'mujhe dobara call mat karna', 'phone mat karo', 'call karna band karo', 'phir se call mat karna',
  'inime call pannaadheenga', 'thirumba call panna vendaam', 'call panradha niruththunga',
  'मुझे दोबारा कॉल मत करना', 'कॉल करना बंद करो', 'फिर से फ़ोन मत करना',
  'இனிமே கால் பண்ணாதீங்க', 'திரும்ப call பண்ண வேண்டாம்', 'இனிமேல் போன் பண்ணாதீங்க',
];
const NOT_STOP = [
  "I'll pay later", "please don't send it", 'nahi', 'vendaam', 'No', 'call me later', "I don't handle payments",
  'abhi call mat karo, shaam ko karna', "don't call before 5", "don't call me now, call in the evening",
  'ippo call pannaadheenga, saayangaalam pannunga', 'meeting mein hoon, call mat karo',
  "don't call me at the office, call on my mobile", 'phir call nahi aaya', 'kabhi phone nahi uthate',
  'haan, bhej do', 'hmm', 'UTR 4521, 19 November', 'shaam 5 baje', 'मत भेजो', 'नहीं', 'இல்ல', 'வேண்டாம்',
  'अभी कॉल मत करो, शाम को करना', 'இப்போ கால் பண்ணாதீங்க, அப்புறம் பண்ணுங்க',
  ...Object.values(SAMPLE_YES_NO).flat(),
];

test('stop_calling is the eighth reply type, with its own label, after the seven', () => {
  assert.deepEqual(INTENTS, ['promised', 'vague', 'paid', 'dispute', 'call_later', 'wrong_person', 'unclear', 'stop_calling']);
  assert.equal(INTENT_LABELS.stop_calling, 'Asked not to call');
});

test('a buyer asking not to be called again is read as stop_calling, in English, Hindi and Tamil, in any script', () => {
  for (const text of STOP_LINES) assert.equal(classifyReply(text, TODAY).intent, 'stop_calling', text);
});

test('a refusal for now, a call-later, a no at the bill offer and the other call answers are not stop_calling', () => {
  for (const text of NOT_STOP) assert.notEqual(classifyReply(text, TODAY).intent, 'stop_calling', text);
});

test('the sample stop replies are read as stop_calling, and the old samples are unchanged', () => {
  for (const language of ['hi', 'ta', 'en']) {
    assert.ok(SAMPLE_STOP_REPLIES[language].length > 0, language);
    for (const text of SAMPLE_STOP_REPLIES[language]) assert.equal(classifyReply(text, TODAY).intent, 'stop_calling', text);
  }
  assert.deepEqual(SAMPLE_REPLIES, {
    hi: ['30 tareekh tak kar denge', 'agle hafte dekhte hain', 'payment kal hi kar diya', 'maal mein defect tha',
      'meeting mein hoon, shaam ko call karo', 'main accounts mein nahi hoon'],
    ta: ['30-ku kudukkuren', 'adutha vaaram paakalam', 'already pay pannitten', 'sarakku quality sari illa',
      'meeting-la irukken, aprom call pannunga', 'naan accounts paakaradhu illa'],
    en: ["I'll pay by the 30th", 'Next week, maybe', 'We already paid', 'The goods were damaged',
      "I'm in a meeting, call me later", "I don't handle payments"],
  });
});

test('asked not to call, KaasuPesu apologises, says it will tell the owner, and ends the call', () => {
  // Arrange and act
  const { state, out } = runCall(rameshBill(), contact('ramesh'), [reply('mujhe dobara call mat karna', 12)]);

  // Assert
  assert.deepEqual(glosses(out[1]), [STOP_LINE, 'Thank you so much, Ramesh ji.']);
  assert.equal(out[1][0].key, 'stopCalling');
  assert.equal(out[1][0].speak.lang, 'hi-IN');
  assert.equal(out[1][0].speak.tone, 'gently');
  assert.deepEqual(
    { outcome: state.outcome, ended: state.ended, billSent: state.billSent, keyMoment: state.keyMoment },
    { outcome: 'stop_calling', ended: true, billSent: false, keyMoment: { label: 'Asked not to call', at: 12 } },
  );
  const priya = runCall(seedBill('b-priya'), contact('priya'), [reply('inime call pannaadheenga', 5)]);
  assert.equal(priya.out[1][0].speak.lang, 'ta-IN');
  assert.equal(priya.state.outcome, 'stop_calling');
  const john = runCall(seedBill('b-john'), contact('john'), [reply("Please don't call me again", 5)]);
  assert.equal(john.out[1][0].text, "I'm sorry for the trouble. I'll let Lakshmi Fabrics know, and we won't call you again.");
});

test('a refusal after another question still ends the call: at the callback time, the bill offer, the payment contact and the paid reference', () => {
  const later = runCall(rameshBill(), contact('ramesh'), [reply('meeting mein hoon, shaam ko call karo', 6), reply("don't call me again", 12)]);
  assert.deepEqual(glosses(later.out[2]), [STOP_LINE, 'Thank you so much, Ramesh ji.']);
  assert.deepEqual([later.state.outcome, later.state.callback], ['stop_calling', '']);

  const promised = runCall(rameshBill(), contact('ramesh'), [reply('30 tareekh tak kar denge', 8), reply("don't call me again", 14)]);
  assert.deepEqual([promised.state.outcome, promised.state.billSent, promised.state.promisedDate], ['stop_calling', false, '2026-11-30']);
  const kept = applyCallOutcome(rameshBill(), promised.state, { time: '20 Nov', date: '2026-11-20' });
  assert.deepEqual([kept.promisedDate, kept.promises], ['2026-11-30', [{ date: '2026-11-30', madeOn: '2026-11-20' }]]);

  const wrong = runCall(rameshBill(), contact('ramesh'), [reply('main accounts mein nahi hoon', 7), reply('do not call this number again', 11)]);
  assert.equal(wrong.state.outcome, 'stop_calling');
  const paid = runCall(rameshBill(), contact('ramesh'), [reply('payment kal hi kar diya', 9), reply('stop calling me', 15)]);
  assert.deepEqual([paid.state.outcome, paid.state.reference], ['stop_calling', '']);
});

test('the rule beats a model label, and a model stop_calling label is used', () => {
  const callLater = { intent: 'call_later', dateText: '', reason: 'later', tone: 'calm' };
  const ruled = runCall(rameshBill(), contact('ramesh'), [reply('mujhe dobara call mat karna', 5, callLater)]);
  assert.equal(ruled.state.outcome, 'stop_calling');
  const stop = { intent: 'stop_calling', dateText: '', reason: '', tone: 'annoyed' };
  const model = runCall(rameshBill(), contact('ramesh'), [reply('please take us off your list', 5, stop)]);
  assert.deepEqual([model.state.outcome, model.state.tone, model.state.ended], ['stop_calling', 'annoyed', true]);
  assert.deepEqual(glosses(model.out[1]), [STOP_LINE, 'Thank you so much, Ramesh ji.']);
});

test('the owner hears who asked not to be called, and the next step is to speak to them directly', () => {
  const { state, ctx } = runCall(rameshBill(), contact('ramesh'), [reply('mujhe dobara call mat karna', 12)]);
  const summary = summarizeCall(state, ctx);
  assert.equal(summary.intent, 'stop_calling');
  assert.equal(summary.detail, 'mujhe dobara call mat karna');
  assert.equal(summary.voiceNote.text, 'Ramesh sir inime call panna vendaam-nu sonnaru. Ini naan call panna maatten.');
  assert.equal(summary.voiceNote.speak.lang, 'ta-IN');
  assert.equal(summary.nextStep, 'Neenga Ramesh sir kitta nerla pesunga.');
  assert.deepEqual(summary.keyMoment, { label: 'Asked not to call', at: 12 });
});

test('the model is offered stop_calling, and its stop_calling label passes the check', () => {
  const body = buildClassifyRequest("don't call me again", 'By what date can you clear it?');
  assert.ok(body.response_format.json_schema.schema.properties.intent.enum.includes('stop_calling'));
  assert.match(body.messages[0].content, /stop_calling: /);
  assert.deepEqual(
    validateClassification({ intent: 'stop_calling', date_text: '', reason: '', tone: 'annoyed' }),
    { intent: 'stop_calling', dateText: '', reason: '', tone: 'annoyed' },
  );
});

test('a call that ends with stop_calling is saved and loaded back', () => {
  // Arrange
  const { state, out, ctx } = runCall(rameshBill(), contact('ramesh'), [reply('mujhe dobara call mat karna', 12)]);
  const turns = [
    ...out[0].map((line) => ({ who: 'agent', line, at: 0 })),
    { who: 'buyer', text: 'mujhe dobara call mat karna', at: 12, source: 'text' },
    ...out[1].map((line) => ({ who: 'agent', line, at: 13 })),
  ];
  const record = {
    time: '20 Nov, 3:42 pm', turns, summary: summarizeCall(state, ctx), date: TODAY, outcome: state.outcome,
    promisedDate: state.promisedDate, auto: false,
  };
  const bill = applyCallOutcome(rameshBill(), state, record);
  const seed = { today: TODAY, contacts: [...CONTACTS], bills: [...BILLS], settings: { upiId: '' } };

  // Act
  const saved = toSaved({ today: TODAY, contacts: [contact('ramesh', { doNotCall: true })], bills: [bill], settings: { upiId: '' } });
  const loaded = fromSaved(JSON.stringify(saved), seed);

  // Assert
  assert.equal(loaded.ok, true, loaded.reason);
  assert.equal(loaded.data.bills[0].calls[0].outcome, 'stop_calling');
  assert.equal(loaded.data.contacts[0].doNotCall, true);
});

// --- 3. The owner's commands --------------------------------------------------------------------------------

test('the owner marks a bill paid by voice: a read-back, a yes, then one event', () => {
  // Arrange and act
  const { state, out } = runOwner([say('John-oda payment vandhuchu', 'speech'), say('aamaa', 'speech')]);

  // Assert
  assert.deepEqual(texts(out[0]), ['Metro Retail, ₹18,000, September 15 bill. Paid-nu mark pannattuma?']);
  assert.equal(out[0].events.length, 0);
  assert.deepEqual(texts(out[1]), ['Seri, Metro Retail bill paid-nu mark pannitten.']);
  assert.deepEqual(out[1].events, [{ type: 'markPaid', billId: 'b-john', paidDate: TODAY, source: 'owner' }]);
  assert.deepEqual([state.step, state.command], ['idle', null]);
});

test('each way the owner says a buyer paid reads as the command', () => {
  const bills = [...BILLS, rameshBill()];
  const said = ['Ramesh pay pannittaaru', 'Ramesh paid', 'Sharma Garments payment vandhuduchu', 'Ramesh has paid 40,000',
    'Ramesh full payment kuduthuttaaru'];
  for (const text of said) {
    const { out, state } = runOwner([say(text)], { bills });
    assert.deepEqual(texts(out[0]), ['Sharma Garments, ₹40,000, October 12 bill. Paid-nu mark pannattuma?'], text);
    assert.equal(state.step, 'confirmingCommand', text);
  }
});

test('a buyer with no unpaid bill gets one line and nothing changes', () => {
  const none = runOwner([say('Ramesh paid')]); // Ramesh has no bill in the seed data
  assert.deepEqual(texts(none.out[0]), ['Ramesh-ku baakki bill edhuvum illa.']);
  assert.deepEqual([none.out[0].events, none.state.step], [[], 'idle']);
  const paidAlready = runOwner([say('Priya payment vandhuduchu')], { bills: [{ ...seedBill('b-priya'), paid: true }] });
  assert.deepEqual(keys(paidAlready.out[0]), ['noOpenBill']);
  const noBillsInCtx = ownerStep(initialOwnerState(), say('John paid'), { contacts: CONTACTS, owner: OWNER, today: TODAY });
  assert.deepEqual(keys(noBillsInCtx), ['noOpenBill']);
});

test('a buyer with two unpaid bills is asked which, by amount, and the answer picks the bill', () => {
  const bills = [...BILLS, priyaBill()];
  const byAmount = runOwner([say('Priya payment vandhuduchu'), say('12,000'), say('seri')], { bills });
  assert.deepEqual(texts(byAmount.out[0]), ['Priya-oda endha bill? ₹25,000-aa, ₹12,000-aa?']);
  assert.equal(byAmount.out[0].replies[0].speak.lang, 'ta-IN');
  assert.deepEqual(texts(byAmount.out[1]), ['Kovai Stores, ₹12,000, November 5 bill. Paid-nu mark pannattuma?']);
  assert.deepEqual(byAmount.out[2].events, [{ type: 'markPaid', billId: 'b-priya-2026-11-05', paidDate: TODAY, source: 'owner' }]);

  const byDate = runOwner([say('Priya payment vandhuduchu'), say('October 20 bill'), say('aamaa')], { bills });
  assert.equal(byDate.out[2].events[0].billId, 'b-priya');

  const unsure = runOwner([say('Priya payment vandhuduchu'), say('hmm'), say('illa')], { bills });
  assert.deepEqual(texts(unsure.out[1]), texts(unsure.out[0]));
  assert.deepEqual(texts(unsure.out[2]), ['Seri, edhuvum maaththala.']);
  assert.deepEqual([unsure.out[2].events, unsure.state.step], [[], 'idle']);
});

test('two unpaid bills of the same amount are told apart by their dates', () => {
  const bills = [...BILLS, priyaBill({ amount: 25000 })];
  const { out } = runOwner([say('Priya payment vandhuduchu'), say('November 5'), say('aamaa')], { bills });
  assert.deepEqual(texts(out[0]), ['Priya-oda endha bill? ₹25,000 October 20 bill-aa, ₹25,000 November 5 bill-aa?']);
  assert.equal(out[2].events[0].billId, 'b-priya-2026-11-05');
});

test('the owner pauses calls to a buyer by voice', () => {
  for (const text of ['Priya-ku call panna vendaam', 'pause calls to Priya', 'Priya-va call pannaadhe']) {
    const { out, state } = runOwner([say(text), say('seri')]);
    assert.deepEqual(texts(out[0]), ['Priya-ku calls pause pannattuma?'], text);
    assert.deepEqual(texts(out[1]), ['Seri, Priya-ku calls pause pannitten.'], text);
    assert.deepEqual(out[1].events, [{ type: 'pauseCalls', contactId: 'priya' }], text);
    assert.equal(state.step, 'idle');
  }
});

test('the owner resumes calls to a paused buyer', () => {
  const contacts = CONTACTS.map((c) => (c.id === 'priya' ? { ...c, paused: true } : c));
  for (const text of ['Priya-ku thirumba call pannu', 'resume calls to Priya']) {
    const { out } = runOwner([say(text), say('aamaa')], { contacts });
    assert.deepEqual(texts(out[0]), ['Priya-ku thirumba call panna aarambikkattuma?'], text);
    assert.deepEqual(texts(out[1]), ['Seri, Priya-ku calls thirumba on pannitten.'], text);
    assert.deepEqual(out[1].events, [{ type: 'resumeCalls', contactId: 'priya' }], text);
  }
  const notPaused = runOwner([say('resume calls to Priya')]); // said in so many words: a command for any saved buyer
  assert.deepEqual(keys(notPaused.out[0]), ['confirmResume']);
});

test("the owner's voice does not lift a buyer's own request not to be called", () => {
  const contacts = CONTACTS.map((c) => (c.id === 'priya' ? { ...c, doNotCall: true } : c));
  for (const text of ['Priya-ku thirumba call pannu', 'resume calls to Priya']) {
    const { out, state } = runOwner([say(text)], { contacts });
    assert.deepEqual(texts(out[0]), ['Priya madam inime call panna vendaam-nu sonnaanga. Neenga nerla pesunga.'], text);
    assert.deepEqual([out[0].events, state.step], [[], 'idle'], text);
  }
});

test('at the pause and paid read-backs, a reply that asks for a call is not a yes', () => {
  const pause = runOwner([say('pause calls to Priya'), say('Priya-ku call pannu')]);
  assert.deepEqual([keys(pause.out[1]), pause.out[1].events], [['confirmPause'], []]);
  const paid = runOwner([say('John paid'), say('John-ku call pannunga')]);
  assert.deepEqual([keys(paid.out[1]), paid.out[1].events], [['confirmPaid'], []]);
});

test('at a command read-back, "hmm" is asked again, a no cancels, and saying the command again is a yes', () => {
  const unclear = runOwner([say('Priya-ku call panna vendaam'), say('hmm')]);
  assert.deepEqual(texts(unclear.out[1]), ['Priya-ku calls pause pannattuma?']);
  assert.deepEqual([unclear.out[1].events, unclear.state.step], [[], 'confirmingCommand']);
  const refused = runOwner([say('Priya-ku call panna vendaam'), say('vendaam')]);
  assert.deepEqual(texts(refused.out[1]), ['Seri, edhuvum maaththala.']);
  assert.deepEqual([refused.out[1].events, refused.state.step, refused.state.command], [[], 'idle', null]);
  const restated = runOwner([say('Priya-ku call panna vendaam'), say('Priya-ku call panna vendaam')]);
  assert.deepEqual(restated.out[1].events, [{ type: 'pauseCalls', contactId: 'priya' }]);
  const silent = runOwner([say('pause calls to Priya'), { kind: 'silence' }]);
  assert.deepEqual([keys(silent.out[1]), silent.state.step], [['notHeard'], 'confirmingCommand']);
});

test('a command that names no saved contact asks for the name and changes nothing', () => {
  for (const text of ['Gupta Traders payment vandhuduchu', 'pause calls']) {
    const { out, state } = runOwner([say(text)]);
    assert.deepEqual(texts(out[0]), ['Yaarunu puriyala. Peyar-oda thirumba sollunga.'], text);
    assert.deepEqual([out[0].events, state.step], [[], 'idle'], text);
  }
});

test('notes that are not commands are read exactly as before', () => {
  const paused = CONTACTS.map((c) => (c.id === 'priya' ? { ...c, paused: true } : c));
  const cases = [
    [OWNER_NOTE, CONTACTS, 'readBack'],
    ['Ramesh innum pay pannala', CONTACTS, 'askAmount'],
    ['John not paid', CONTACTS, 'askAmount'],
    ["Ramesh hasn't paid", CONTACTS, 'askAmount'],
    ['payment innum varala', CONTACTS, 'askContact'],
    ['Ramesh-ku 40,000 baakki, October 12 bill, payment varala', CONTACTS, 'readBack'],
    ['Priya-ku thirumba call pannu', CONTACTS, 'askAmount'], // not paused: a chase, as before
    ['Priya-ku thirumba call pannu, 25,000 baakki, October 20 bill', paused, 'readBack'],
    ['Ramesh paid half', CONTACTS, 'askAmount'], // a part payment is not a paid bill
    ['Priya-ku call pannunga, pause illama', CONTACTS, 'askAmount'], // asks for a call: not a pause
  ];
  for (const [text, contacts, key] of cases) {
    const { out } = runOwner([say(text)], { contacts });
    assert.deepEqual(keys(out[0]), [key], text);
  }
  assert.deepEqual(texts(runOwner([say(OWNER_NOTE)]).out[0]), [READ_BACK]);
});

test('a command in the middle of a note drops the half-made note', () => {
  const { out } = runOwner([say('Sharma Garments kitta baakki irukku'), say('John paid'), say('aamaa'), say('40,000')]);
  assert.deepEqual(keys(out[0]), ['askAmount']);
  assert.deepEqual(keys(out[1]), ['confirmPaid']);
  assert.equal(out[2].events[0].type, 'markPaid');
  assert.deepEqual(keys(out[3]), ['askContact']); // a fresh note: Sharma Garments was dropped
});

// --- 4. The new lines ----------------------------------------------------------------------------------------

test('the new owner lines are short Tanglish lines with a Tamil voice, and every new line carries a tone', () => {
  const twoBills = [...BILLS, priyaBill()];
  const paused = CONTACTS.map((c) => (c.id === 'priya' ? { ...c, paused: true } : c));
  const ownerReplies = [
    runOwner([say('John paid'), say('aamaa')]), runOwner([say('Ramesh paid')]),
    runOwner([say('Priya paid'), say('illa')], { bills: twoBills }), runOwner([say('pause calls to Priya'), say('seri')]),
    runOwner([say('resume calls to Priya'), say('seri')], { contacts: paused }), runOwner([say('pause calls')]),
    runOwner([say('resume calls to Priya')], { contacts: CONTACTS.map((c) => ({ ...c, doNotCall: true })) }),
  ].flatMap(({ out }) => out.flatMap((step) => step.replies));
  const { state, ctx, out } = runCall(rameshBill(), contact('ramesh'), [reply('stop calling me', 4)]);
  const lines = [...ownerReplies, summarizeCall(state, ctx).voiceNote];
  assert.equal(new Set(lines.map((line) => line.key)).size, 12);
  for (const line of lines) {
    assert.ok(line.text.split(/\s+/).length < 15, line.text);
    assert.equal(line.speak.lang, 'ta-IN', line.key);
  }
  const buyerLines = ['hi', 'ta', 'en'].map((language) => runCall(rameshBill({ language }), contact('ramesh'), [reply('stop calling me', 4)]).out[1][0]);
  for (const line of [...lines, ...out[1], ...buyerLines]) {
    assert.ok(VOICE_TONES.includes(line.speak.tone), `${line.key}: ${line.speak.tone}`);
    assert.ok(![line.text, line.speak.text, line.fallback].join(' ').includes('['), line.key);
  }
});

// --- Review findings (9 Dec): "don't call me" said together with another answer ----------------------------------

const ENGINE_TODAY = '2026-11-20';

test('a promise or a payment said with "don\'t call me" keeps the promise or the payment', () => {
  const promised = classifyReply('30 tareekh tak kar denge, phir call mat karna', ENGINE_TODAY);
  assert.equal(promised.intent, 'promised');
  assert.equal(promised.date, '2026-11-30');
  assert.equal(classifyReply("I'll pay by the 30th, don't call me", ENGINE_TODAY).intent, 'promised');
  assert.equal(classifyReply("We already paid, don't call me", ENGINE_TODAY).intent, 'paid');
});

test('a buyer who names someone else to call, or a better time, is not asking to stop', () => {
  for (const text of [
    'Mujhe call mat karo, Suresh ji se baat kariye',
    "Don't call me, call Suresh on 98400 12345",
    'do not call me during work, call on sunday',
  ]) {
    assert.notEqual(classifyReply(text, ENGINE_TODAY).intent, 'stop_calling', text);
  }
});

test('the plain stop requests still stop', () => {
  for (const text of ['mujhe dobara call mat karna', "Please don't call me again", 'inime call pannaadheenga', 'stop calling me']) {
    assert.equal(classifyReply(text, ENGINE_TODAY).intent, 'stop_calling', text);
  }
});

test('on the call, a promise with "phir call mat karna" is repeated and the bill is offered', () => {
  const ctx = { bill: BILLS[1], contact: CONTACTS[2], owner: OWNER, today: ENGINE_TODAY };
  const { state } = startCall(ctx);
  const next = callStep(state, { kind: 'reply', text: "I'll pay by the 30th, don't call me", at: 5 }, ctx);
  assert.equal(next.state.outcome, 'promised');
  assert.equal(next.state.phase, 'awaitBillOffer');
});

test('"Priya paid 10000 of 25000, chase the rest" is not a paid command', () => {
  const contacts = CONTACTS.map((c) => ({ ...c }));
  const bills = BILLS.map((b) => ({ ...b }));
  const ctx = { contacts, owner: OWNER, today: ENGINE_TODAY, bills };
  const { events } = ownerStep(initialOwnerState(), { kind: 'utterance', text: 'Priya paid 10000 of 25000, chase the rest', source: 'text' }, ctx);
  assert.equal(events.some((e) => e.type === 'markPaid'), false);
  const { state } = ownerStep(initialOwnerState(), { kind: 'utterance', text: 'Priya paid 10000 of 25000, chase the rest', source: 'text' }, ctx);
  assert.notEqual(state.step, 'confirmingCommand');
});

test('two bills with the same amount and date: the owner\'s answer picks one instead of asking again', () => {
  const contacts = CONTACTS.map((c) => ({ ...c }));
  const twin = { ...BILLS[0], id: 'b-priya-2026-10-20', promises: [] };
  const ctx = { contacts, owner: OWNER, today: ENGINE_TODAY, bills: [BILLS[0], twin] };
  const asked = ownerStep(initialOwnerState(), { kind: 'utterance', text: 'Priya paid', source: 'text' }, ctx);
  assert.equal(asked.state.step, 'choosingBill');
  const answered = ownerStep(asked.state, { kind: 'utterance', text: '25000', source: 'text' }, ctx);
  assert.equal(answered.state.step, 'confirmingCommand');
});
