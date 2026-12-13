// Tests for saved data (Round 3, plan item 8): what goes into the browser's storage and what is trusted back.
// Pure: the page owns localStorage; these functions only shape and check the data.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { STORE_VERSION, STORE_KEY, toSaved, fromSaved } from '../src/store.js';
import { INTENTS } from '../src/parse.js';

// --- Fixtures (built here, not taken from src/lines.js, which other work may change) -------------------

const line = (key, text, lang = 'hi-IN') => ({
  key, text, gloss: `${text} (en)`, speak: { lang, text, tone: 'warmly' }, fallback: text,
});
const voiceNote = {
  key: 'voiceNote', text: 'Ramesh sir November 30-kulla pay pannidrennu sonnaru.', gloss: null,
  speak: { lang: 'ta-IN', text: 'ரமேஷ் சார் சொன்னாரு.', tone: 'warmly' }, fallback: 'Ramesh sir said November 30.',
};
const callRecord = (overrides = {}) => ({
  time: '20 Nov, 3:42 pm',
  turns: [
    { who: 'agent', line: line('greeting', 'नमस्ते Ramesh ji'), at: 0 },
    { who: 'buyer', text: '30 tareekh tak kar denge', at: 7, audioUrl: 'blob:http://localhost/abc', source: 'speech', score: 0.84 },
    { who: 'buyer', text: '(no answer)', at: 15, silent: true },
    { who: 'agent', line: line('confirmPromise', 'तो, 30 नवंबर।'), at: 16 },
  ],
  summary: {
    intent: 'promised', detail: '30 November', tone: 'calm', nextStep: 'November 30-ku apram payment varalainna, thirumba call.',
    keyMoment: { label: 'Promise', at: 7 }, voiceNote,
  },
  date: '2026-11-20', outcome: 'promised', promisedDate: '2026-11-30', auto: false,
  ownerNote: [{ text: 'Delhi-la Sharma Garments kitta 40,000 baakki', source: 'speech', score: 0.9 }, { text: 'Aamaa', source: 'text', score: null }],
  ...overrides,
});
const contact = (id, name, overrides = {}) => ({
  id, name, business: `${name} Stores`, city: 'Delhi', language: 'hi', phone: '', callName: `${name} ji`,
  ownerRef: `${name} sir`, pronoun: 'he', aliases: [name.toLowerCase()], paused: false, doNotCall: false, ...overrides,
});
const bill = (id, contactId, overrides = {}) => ({
  id, contactId, amount: 40000, billDate: '2026-10-12', promisedDate: '2026-11-30', paid: false, disputed: false,
  language: 'hi', calls: [callRecord()], paidDate: null, paidSource: null,
  promises: [{ date: '2026-11-30', madeOn: '2026-11-20' }], complaint: null, ...overrides,
});

const SEED = Object.freeze({ today: '2026-11-20', contacts: [contact('ramesh', 'Ramesh')], bills: [], settings: { upiId: '' } });
const STATE = Object.freeze({
  today: '2026-11-25',
  contacts: [contact('ramesh', 'Ramesh'), contact('c-kovai-stores', 'Kovai', { language: 'ta', pronoun: 'she' })],
  bills: [
    bill('b-ramesh-2026-10-12', 'ramesh'),
    bill('b-c-kovai-stores-2026-09-01', 'c-kovai-stores', {
      language: null, calls: [], promisedDate: null, promises: [], paid: true, paidDate: '2026-11-24', paidSource: 'owner',
    }),
  ],
  settings: { upiId: 'lakshmi.fabrics@okhdfcbank' },
});

// What a load should give back: the saved object without its version.
const withoutVersion = ({ version, ...data }) => data;

// Saved data with one change made by `change`, which receives a deep copy it may edit.
function savedWith(change) {
  const saved = structuredClone(toSaved(STATE));
  change(saved);
  return saved;
}
// The Round 3 fields of the first contact, the first bill and its first call record, and the setting.
const newFieldsOf = ({ contacts: [c], bills: [b], settings }) => [
  c.paused, c.doNotCall, b.paidDate, b.paidSource, b.promises, b.complaint,
  b.calls[0].date, b.calls[0].outcome, b.calls[0].promisedDate, b.calls[0].auto, settings, b.invoiceNo,
  b.calls[0].ownerNote, b.calls[0].turns[1].score,
];
const EMPTY_NEW_FIELDS = [false, false, null, null, [], null, null, null, null, false, { upiId: '', borrowRatePercent: null }, null, [], null];

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

// --- The constants ---------------------------------------------------------------------------------------

test('the store has version 1 and its own storage key', () => {
  assert.equal(STORE_VERSION, 1);
  assert.equal(STORE_KEY, 'kaasupesu.round3');
});

// --- toSaved -----------------------------------------------------------------------------------------------

test('toSaved gives the version, the date, the bills, the contacts and the setting, and survives JSON', () => {
  const saved = toSaved(STATE);
  assert.deepEqual(Object.keys(saved), ['version', 'today', 'bills', 'contacts', 'settings']);
  assert.equal(saved.version, STORE_VERSION);
  assert.equal(saved.today, '2026-11-25');
  assert.deepEqual(saved.settings, { upiId: 'lakshmi.fabrics@okhdfcbank', borrowRatePercent: null });
  assert.deepEqual(JSON.parse(JSON.stringify(saved)), saved);
});

test('toSaved keeps only the fields in the data shapes and drops the recording URL', () => {
  // Arrange
  const state = {
    ...STATE,
    contacts: [{ ...STATE.contacts[0], secret: 'x' }, STATE.contacts[1]],
    bills: [{ ...STATE.bills[0], extra: 1, calls: [{ ...callRecord(), state: { phase: 'ended' } }] }, STATE.bills[1]],
    settings: { upiId: '', theme: 'note' },
    chat: [{ who: 'bot' }],
  };

  // Act
  const saved = toSaved(state);
  const [savedBill] = saved.bills;
  const [record] = savedBill.calls;

  // Assert
  assert.deepEqual(Object.keys(saved.contacts[0]), [
    'id', 'name', 'business', 'city', 'language', 'phone', 'callName', 'ownerRef', 'pronoun', 'aliases', 'paused', 'doNotCall',
  ]);
  assert.deepEqual(Object.keys(savedBill), [
    'id', 'contactId', 'amount', 'billDate', 'promisedDate', 'paid', 'disputed', 'language', 'calls',
    'paidDate', 'paidSource', 'promises', 'complaint', 'invoiceNo',
  ]);
  assert.deepEqual(Object.keys(record), ['time', 'turns', 'summary', 'date', 'outcome', 'promisedDate', 'auto', 'ownerNote']);
  assert.deepEqual(record.turns[1], { who: 'buyer', text: '30 tareekh tak kar denge', at: 7, source: 'speech', silent: false, score: 0.84 });
  assert.deepEqual(record.ownerNote, callRecord().ownerNote);
  assert.deepEqual(saved.settings, { upiId: '', borrowRatePercent: null });
  assert.equal(JSON.stringify(saved).includes('blob:'), false);
});

test('toSaved gives each missing new field its empty value', () => {
  // Arrange: the shapes as they were before Round 3
  const { paused, doNotCall, ...oldContact } = contact('ramesh', 'Ramesh');
  const { date, outcome, promisedDate, auto, ownerNote, ...noAuditRecord } = callRecord();
  const oldRecord = { ...noAuditRecord, turns: noAuditRecord.turns.map(({ score, ...turn }) => turn) };
  const oldBill = {
    id: 'b-ramesh', contactId: 'ramesh', amount: 40000, billDate: '2026-10-12', promisedDate: null,
    paid: false, disputed: false, language: null, calls: [oldRecord],
  };

  // Act
  const saved = toSaved({ today: '2026-11-20', contacts: [oldContact], bills: [oldBill], settings: {} });

  // Assert
  assert.deepEqual(newFieldsOf(saved), EMPTY_NEW_FIELDS);
});

test('toSaved does not change its argument', () => {
  const state = deepFreeze(structuredClone(STATE));
  const before = structuredClone(state);
  const saved = toSaved(state);
  assert.deepEqual(state, before);
  assert.notEqual(saved.bills, state.bills);
  assert.notEqual(saved.bills[0], state.bills[0]);
});

test('toSaved never throws, even on state it does not recognise', () => {
  const empty = toSaved({});
  const nothing = toSaved(undefined);
  const odd = toSaved({ today: 5, bills: 'x', contacts: [null, 7], settings: null });
  assert.deepEqual(empty, { version: STORE_VERSION, today: null, bills: [], contacts: [], settings: { upiId: '', borrowRatePercent: null } });
  assert.deepEqual(nothing, empty);
  assert.equal(typeof JSON.stringify(odd), 'string');
});

// --- fromSaved: what it trusts -------------------------------------------------------------------------

test('a save loads back as the same data, from a string or from an object', () => {
  const saved = toSaved(STATE);
  const fromString = fromSaved(JSON.stringify(saved), SEED);
  const fromObject = fromSaved(structuredClone(saved), SEED);
  assert.equal(fromString.ok, true);
  assert.deepEqual(fromString.data, withoutVersion(saved));
  assert.deepEqual(fromObject, fromString);
});

test('a load keeps bills, contacts and call records in the order they were saved', () => {
  // Arrange
  const records = ['21 Nov, 10:00 am', '20 Nov, 3:42 pm', '23 Nov, 9:15 am'].map((time) => callRecord({ time }));
  const contacts = [STATE.contacts[1], STATE.contacts[0]];
  const state = { ...STATE, contacts, bills: [STATE.bills[1], { ...STATE.bills[0], calls: records }] };

  // Act
  const { ok, data } = fromSaved(JSON.stringify(toSaved(state)), SEED);

  // Assert
  assert.equal(ok, true);
  assert.deepEqual(data.contacts.map((c) => c.id), ['c-kovai-stores', 'ramesh']);
  assert.deepEqual(data.bills.map((b) => b.id), ['b-c-kovai-stores-2026-09-01', 'b-ramesh-2026-10-12']);
  assert.deepEqual(data.bills[1].calls.map((r) => r.time), records.map((r) => r.time));
});

test('saved data from before the new fields loads with their empty values', () => {
  // Arrange
  const saved = savedWith((s) => {
    for (const c of s.contacts) { delete c.paused; delete c.doNotCall; }
    for (const b of s.bills) {
      delete b.paidDate; delete b.paidSource; delete b.promises; delete b.complaint;
      for (const r of b.calls) {
        delete r.date; delete r.outcome; delete r.promisedDate; delete r.auto; delete r.ownerNote;
        for (const t of r.turns) delete t.score;
      }
    }
    delete s.settings;
  });

  // Act
  const { ok, data } = fromSaved(JSON.stringify(saved), SEED);

  // Assert
  assert.equal(ok, true);
  assert.deepEqual(newFieldsOf(data), EMPTY_NEW_FIELDS);
});

test('a load drops fields it does not know', () => {
  const saved = savedWith((s) => {
    s.extra = 1;
    s.contacts[0].note = '<img src=x>';
    s.bills[0].calls[0].turns[0].line.html = '<b>';
    s.settings.theme = 'note';
  });
  const { ok, data } = fromSaved(saved, SEED);
  assert.equal(ok, true);
  assert.deepEqual(data, withoutVersion(toSaved(STATE)));
});

test('a load cuts names to 80 characters and transcript lines to 300, without splitting a character', () => {
  // Arrange
  const longName = `${'R'.repeat(79)}😀${'x'.repeat(30)}`;
  const longLine = 'y'.repeat(400);
  const saved = savedWith((s) => {
    Object.assign(s.contacts[0], { name: longName, aliases: [longName] });
    s.bills[0].calls[0].turns[1].text = longLine;
    s.bills[0].calls[0].turns[0].line.text = longLine;
  });

  // Act
  const { ok, data } = fromSaved(saved, SEED);

  // Assert
  assert.equal(ok, true);
  assert.equal(data.contacts[0].name, `${'R'.repeat(79)}😀`);
  assert.equal(data.contacts[0].aliases[0], `${'R'.repeat(79)}😀`);
  assert.equal(data.bills[0].calls[0].turns[1].text, 'y'.repeat(300));
  assert.equal(data.bills[0].calls[0].turns[0].line.text, 'y'.repeat(300));
});

// Loads saved data with one change made, and gives the result.
const loadWith = (change) => fromSaved(JSON.stringify(savedWith(change)), SEED);

test('a load accepts every outcome the reply reader knows', () => {
  for (const outcome of INTENTS) {
    const { ok } = loadWith((s) => { s.bills[0].calls[0].outcome = outcome; s.bills[0].calls[0].summary.intent = outcome; });
    assert.equal(ok, true, outcome);
  }
});

test('a load accepts an empty UPI ID and a valid one', () => {
  for (const upiId of ['', '9876543210@ybl']) {
    const { ok, data } = loadWith((s) => { s.settings.upiId = upiId; });
    assert.equal(ok, true);
    assert.equal(data.settings.upiId, upiId);
  }
});

test('a load accepts a date equal to or later than the seed date', () => {
  for (const today of ['2026-11-20', '2026-12-31', '2027-02-28']) {
    const { ok, data } = loadWith((s) => { s.today = today; });
    assert.equal(ok, true);
    assert.equal(data.today, today);
  }
});

test('fromSaved does not change its argument', () => {
  const saved = deepFreeze(structuredClone(toSaved(STATE)));
  const { ok, data } = fromSaved(saved, SEED);
  assert.equal(ok, true);
  assert.notEqual(data.bills, saved.bills);
  assert.notEqual(data.bills[0].calls[0], saved.bills[0].calls[0]);
});

// --- fromSaved: what it refuses. Each refusal gives back the seed itself and a reason. -------------------

function assertRefused(result, reason, name = '') {
  assert.equal(result.ok, false, name);
  assert.equal(result.data, SEED, name);
  assert.match(result.reason, reason, name);
}
const refuses = (changes, reason) => changes.forEach((change) => assertRefused(loadWith(change), reason));

test('nothing saved gives back the seed, with its own reason', () => {
  for (const raw of [null, undefined, '']) assertRefused(fromSaved(raw, SEED), /nothing saved/);
});

test('text that is not JSON gives back the seed', () => {
  for (const raw of ['{', 'not json', '{"version":1,}']) assertRefused(fromSaved(raw, SEED), /JSON/);
});

test('saved data that is not an object gives back the seed', () => {
  for (const raw of ['null', '[]', '42', '"text"', 42, true, []]) assertRefused(fromSaved(raw, SEED), /not an object/);
});

test('another version gives back the seed', () => {
  refuses([2, 0, '1', null, undefined].map((version) => (s) => { s.version = version; }), /version/);
});

test('a wrong type anywhere gives back the seed', () => {
  // Arrange: each change breaks one field of a save that loads
  const call = (s) => s.bills[0].calls[0];
  const changes = {
    'bills is not a list': (s) => { s.bills = {}; },
    'contacts is not a list': (s) => { s.contacts = 'ramesh'; },
    'a contact name is a number': (s) => { s.contacts[0].name = 42; },
    'a contact language is unknown': (s) => { s.contacts[0].language = 'fr'; },
    'a contact pronoun is unknown': (s) => { s.contacts[0].pronoun = 'it'; },
    'an alias is not text': (s) => { s.contacts[0].aliases = [1]; },
    'paused is text': (s) => { s.contacts[0].paused = 'yes'; },
    'paid is text': (s) => { s.bills[0].paid = 'yes'; },
    'disputed is missing': (s) => { delete s.bills[0].disputed; },
    'a bill language is unknown': (s) => { s.bills[0].language = 'xx'; },
    'a paid source is unknown': (s) => { s.bills[0].paidSource = 'cash'; },
    'promises is not a list': (s) => { s.bills[0].promises = '2026-11-30'; },
    'a complaint has no approval day': (s) => { s.bills[0].complaint = {}; },
    'calls is not a list': (s) => { s.bills[0].calls = null; },
    'a turn time is text': (s) => { call(s).turns[0].at = '7'; },
    'a turn time is negative': (s) => { call(s).turns[0].at = -1; },
    'a turn speaker is unknown': (s) => { call(s).turns[0].who = 'robot'; },
    'an agent turn has no line': (s) => { delete call(s).turns[0].line; },
    'a buyer turn source is unknown': (s) => { call(s).turns[1].source = 'voice'; },
    'a voice language is unknown': (s) => { call(s).turns[0].line.speak.lang = 'fr-FR'; },
    'a voice tone is unknown': (s) => { call(s).turns[0].line.speak.tone = 'shouted'; },
    'a summary is text': (s) => { call(s).summary = 'promised'; },
    'a key moment is text': (s) => { call(s).summary.keyMoment = 'Promise at 0:07'; },
    'auto is text': (s) => { call(s).auto = 'true'; },
    'a speech score is above 1': (s) => { call(s).turns[1].score = 1.5; },
    'a speech score is below 0': (s) => { call(s).turns[1].score = -0.1; },
    'a speech score is text': (s) => { call(s).turns[1].score = '0.84'; },
    'an owner note is not a list': (s) => { call(s).ownerNote = 'Delhi-la'; },
    'an owner note line is a number': (s) => { call(s).ownerNote[0].text = 5; },
    'an owner note score is above 1': (s) => { call(s).ownerNote[0].score = 2; },
    'settings is a list': (s) => { s.settings = []; },
    'the UPI ID is a number': (s) => { s.settings.upiId = 5; },
  };

  // Act and Assert
  for (const [name, change] of Object.entries(changes)) assertRefused(loadWith(change), /./, name);
});

test('a date that is not an ISO day gives back the seed', () => {
  refuses([
    (s) => { s.today = '20 Nov 2026'; },
    (s) => { s.today = '2026-11-20T00:00:00Z'; },
    (s) => { s.today = '2026-02-30'; },
    (s) => { s.bills[0].billDate = '2026-13-01'; },
    (s) => { s.bills[0].promisedDate = '2026-11-31'; },
    (s) => { s.bills[0].paidDate = 20261124; },
    (s) => { s.bills[0].promises[0].date = 'soon'; },
    (s) => { s.bills[0].promises[0].madeOn = '2026-1-20'; },
    (s) => { s.bills[0].complaint = { approvedOn: 'today' }; },
    (s) => { s.bills[0].calls[0].date = '2026/11/20'; },
    (s) => { s.bills[0].calls[0].promisedDate = ''; },
  ], /ISO day/);
});

test('a date earlier than the seed date gives back the seed', () => {
  refuses([(s) => { s.today = '2026-11-19'; }], /earlier/);
});

test('an amount that is not a positive number gives back the seed', () => {
  const amounts = [0, -40000, '40000', null, Number.NaN, Number.POSITIVE_INFINITY];
  refuses(amounts.map((amount) => (s) => { s.bills[0].amount = amount; }), /amount/);
});

test('a bill whose contact is missing gives back the seed', () => {
  refuses([(s) => { s.bills[0].contactId = 'priya'; }], /contact/);
});

test('an unknown outcome on a call record gives back the seed', () => {
  refuses([(s) => { s.bills[0].calls[0].outcome = 'shouted'; }], /outcome/);
  refuses([(s) => { s.bills[0].calls[0].summary.intent = 'shouted'; }], /intent/);
});

test('a UPI ID that fails the check gives back the seed', () => {
  refuses(['not an id', 'x@ybl&am=1', ' lakshmi@ybl'].map((upiId) => (s) => { s.settings.upiId = upiId; }), /UPI ID/);
});

test('the borrowing rate for the ROI meter is saved with the settings and loads back', () => {
  const state = { ...STATE, settings: { upiId: '', borrowRatePercent: 18.5 } };
  assert.equal(toSaved(state).settings.borrowRatePercent, 18.5);
  const { ok, data } = fromSaved(JSON.stringify(toSaved(state)), SEED);
  assert.equal(ok, true);
  assert.equal(data.settings.borrowRatePercent, 18.5);
});

test('saved data from before the ROI meter loads with no rate', () => {
  const { ok, data } = loadWith((s) => { delete s.settings.borrowRatePercent; });
  assert.equal(ok, true);
  assert.equal(data.settings.borrowRatePercent, null);
});

test('a borrowing rate that is not above 0 and at most 100 gives back the seed', () => {
  refuses([0, -4, 100.1, 'eighteen'].map((rate) => (s) => { s.settings.borrowRatePercent = rate; }), /rate/);
});

test('an invoice number is saved on the bill and loads back; an older bill loads with none', () => {
  const state = { ...STATE, bills: [{ ...STATE.bills[0], invoiceNo: 'LF-2026/118' }, STATE.bills[1]] };
  const { ok, data } = fromSaved(JSON.stringify(toSaved(state)), SEED);
  assert.equal(ok, true);
  assert.deepEqual(data.bills.map((b) => b.invoiceNo), ['LF-2026/118', null]);
  const old = loadWith((s) => { for (const b of s.bills) delete b.invoiceNo; });
  assert.equal(old.ok, true);
  assert.deepEqual(old.data.bills.map((b) => b.invoiceNo), [null, null]);
});

test('an invoice number that fails the check gives back the seed', () => {
  refuses(['<b>1</b>', '-12', 'a'.repeat(25), 'INV#1', 12].map((no) => (s) => { s.bills[0].invoiceNo = no; }), /invoiceNo/);
});

test('an id that is not plain letters, digits and hyphens, or that repeats, gives back the seed', () => {
  refuses([
    (s) => { s.contacts[0].id = 'ram"esh'; s.bills[0].contactId = 'ram"esh'; },
    (s) => { s.bills[0].id = 'b ramesh'; },
    (s) => { s.bills[0].id = ''; },
    (s) => { s.contacts[1].id = s.contacts[0].id; },
    (s) => { s.bills[1].id = s.bills[0].id; },
  ], /id/);
});

test('fromSaved never throws, whatever it is given', () => {
  // Arrange
  const hostile = [
    { get version() { throw new Error('boom'); } },
    { version: 1, today: '2026-11-20', get bills() { throw new Error('boom'); }, contacts: [], settings: { upiId: '' } },
    '{"version":1}',
    Symbol('x'),
    () => {},
  ];

  // Act and Assert
  for (const raw of hostile) assertRefused(fromSaved(raw, SEED), /./);
  assert.doesNotThrow(() => fromSaved('{', undefined));
  assert.equal(fromSaved(JSON.stringify(toSaved(STATE)), undefined).ok, true);
});
