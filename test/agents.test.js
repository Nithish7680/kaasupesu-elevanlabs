// The Agents tab (src/agents.js): five agents, and for each one what it has collected so far, which path it runs on
// and what happens when it fails. Pure: state in, a list out. The fixtures are this file's own, except the seeds.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { agentBoard, AGENT_IDS } from '../src/agents.js';
import { BILLS, CONTACTS } from '../src/lines.js';

const deepFreeze = (value) => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
};

const NO_KEYS = { stt: false, tts: false, llm: false };
const ALL_KEYS = { stt: true, tts: true, llm: true };
const EMPTY_DRAFT = { contactId: null, newContact: null, unknownName: null, phone: null, amount: null, amountHeard: false, amountConfirmed: false, billDate: null, language: null };
const RAMESH = { id: 'ramesh', name: 'Ramesh', business: 'Sharma Garments', city: 'Delhi', language: 'hi', paused: false, doNotCall: false };
const RAMESH_BILL = { id: 'b-ramesh', contactId: 'ramesh', amount: 40000, billDate: '2026-10-12', promisedDate: '2026-11-30', paid: false, disputed: false, language: null, calls: [], promises: [] };
const SUMMARY = { intent: 'promised', detail: '30 November', tone: 'calm', nextStep: 'November 30-ku apram payment varalainna, thirumba call.', keyMoment: null, voiceNote: {} };

const start = (extra = {}) => ({
  chat: [], owner: { step: 'idle', draft: EMPTY_DRAFT }, call: null, bills: [], contacts: [RAMESH], config: NO_KEYS, today: '2026-11-20', ...extra,
});
const agent = (board, id) => board.find((a) => a.id === id);

test('there are five agents, in the order of the demo', () => {
  assert.deepEqual(AGENT_IDS, ['listener', 'reader', 'caller', 'scribe', 'chaser']);
  assert.deepEqual(agentBoard(start()).map((a) => a.id), AGENT_IDS);
});

test('at the start the four demo agents wait and have collected nothing; the Chaser has nothing due', () => {
  const board = agentBoard(start());
  for (const id of ['listener', 'reader', 'caller', 'scribe']) {
    assert.equal(agent(board, id).status, 'waiting', id);
    assert.deepEqual(agent(board, id).collected, [], id);
  }
  assert.equal(agent(board, 'chaser').status, 'done');
});

test('every agent says what it does, what it runs on and what happens when it fails', () => {
  for (const a of agentBoard(start())) {
    for (const field of ['name', 'job', 'runsOn', 'fallback']) assert.ok(a[field] && typeof a[field] === 'string', `${a.id}.${field}`);
  }
});

test('the runs-on line follows the keys: rules and browser voice without keys, GPT and ElevenLabs with them', () => {
  const off = agentBoard(start({ config: NO_KEYS }));
  const on = agentBoard(start({ config: ALL_KEYS }));
  assert.equal(agent(off, 'listener').runsOn, 'Wispr Flow app or the browser speech');
  assert.equal(agent(on, 'listener').runsOn, 'Wispr Flow API');
  const eleven = agentBoard(start({ config: { ...ALL_KEYS, stt: 'elevenlabs' } }));
  assert.equal(agent(eleven, 'listener').runsOn, 'ElevenLabs Scribe API');
  assert.equal(agent(off, 'reader').runsOn, 'Built-in rules');
  assert.equal(agent(on, 'reader').runsOn, 'GPT reading, checked by the rules');
  assert.equal(agent(off, 'caller').runsOn, 'Simulated call · browser voice · rules label replies');
  assert.equal(agent(on, 'caller').runsOn, 'Simulated call · ElevenLabs voice · GPT labels replies');
  assert.equal(agent(on, 'scribe').runsOn, 'Fixed lines');
});

test('the Listener counts what it heard and shows the last message and whether it was spoken or typed', () => {
  const chat = [
    { who: 'bot', line: {} },
    { who: 'owner', text: 'Delhi-la Sharma Garments kitta 40,000 baakki', source: 'speech' },
    { who: 'bot', line: {} },
    { who: 'owner', text: 'Aamaa', source: 'text' },
  ];
  const listener = agent(agentBoard(start({ chat })), 'listener');
  assert.equal(listener.status, 'done');
  assert.deepEqual(listener.collected, [['Messages heard', '2'], ['Last heard', 'Aamaa'], ['Heard as', 'typed']]);
});

test('the Listener cuts a long message and marks a spoken one as voice', () => {
  const chat = [{ who: 'owner', text: 'x'.repeat(200), source: 'speech' }];
  const rows = Object.fromEntries(agent(agentBoard(start({ chat })), 'listener').collected);
  assert.equal(rows['Last heard'].length, 81);
  assert.ok(rows['Last heard'].endsWith('…'));
  assert.equal(rows['Heard as'], 'voice');
});

test('the Reader collects the buyer, the amount, the bill date and the language from a full draft', () => {
  const owner = { step: 'confirming', draft: { ...EMPTY_DRAFT, contactId: 'ramesh', amount: 40000, billDate: '2026-10-12', language: 'hi' } };
  const reader = agent(agentBoard(start({ owner })), 'reader');
  assert.equal(reader.status, 'done');
  assert.equal(reader.needs, null);
  assert.deepEqual(reader.collected, [
    ['Buyer', 'Ramesh, Sharma Garments'], ['Amount', '₹40,000'], ['Bill date', '12 October'], ['Call language', 'Hindi'],
  ]);
});

test('the Reader is working, and says what it still needs, when the draft is partial', () => {
  const owner = { step: 'collecting', draft: { ...EMPTY_DRAFT, contactId: 'ramesh', amount: 40000 } };
  const reader = agent(agentBoard(start({ owner })), 'reader');
  assert.equal(reader.status, 'working');
  assert.equal(reader.needs, 'the bill date');
  assert.deepEqual(reader.collected.map(([label]) => label), ['Buyer', 'Amount', 'Call language']);
});

test('the Reader falls back to the language of the buyer when the draft names none', () => {
  const owner = { step: 'collecting', draft: { ...EMPTY_DRAFT, contactId: 'ramesh' } };
  assert.deepEqual(agent(agentBoard(start({ owner })), 'reader').collected.at(-1), ['Call language', 'Hindi']);
});

test('once a call has started and the draft is empty, the Reader shows the bill that call is about', () => {
  const call = { billId: 'b-ramesh', contactId: 'ramesh', state: { language: 'hi', ended: false, outcome: null, promisedDate: null, billSent: false }, summary: null, auto: false };
  const reader = agent(agentBoard(start({ call, bills: [RAMESH_BILL] })), 'reader');
  assert.equal(reader.status, 'done');
  assert.deepEqual(reader.collected, [
    ['Buyer', 'Ramesh, Sharma Garments'], ['Amount', '₹40,000'], ['Bill date', '12 October'], ['Call language', 'Hindi'],
  ]);
});

test('the Caller waits with no call, works during a call and is done when it ends', () => {
  const live = { billId: 'b-ramesh', contactId: 'ramesh', state: { language: 'hi', ended: false, outcome: null, promisedDate: null, billSent: false }, summary: null, auto: false };
  assert.equal(agent(agentBoard(start({ bills: [RAMESH_BILL] })), 'caller').status, 'waiting');
  assert.equal(agent(agentBoard(start({ call: live, bills: [RAMESH_BILL] })), 'caller').status, 'working');
  const ended = { ...live, state: { ...live.state, ended: true, outcome: 'promised', promisedDate: '2026-11-30', billSent: true } };
  const caller = agent(agentBoard(start({ call: ended, bills: [RAMESH_BILL] })), 'caller');
  assert.equal(caller.status, 'done');
  assert.deepEqual(caller.collected, [['Call language', 'Hindi'], ['Reply type', 'Promised'], ['Promised date', '30 November'], ['Bill sent', 'Yes']]);
});

test('the Caller names the reason of an automatic follow-up', () => {
  const call = { billId: 'b-ramesh', contactId: 'ramesh', auto: true, autoReason: 'missed_promise', summary: null, state: { language: 'hi', ended: false, outcome: null, promisedDate: null, billSent: false } };
  const rows = Object.fromEntries(agent(agentBoard(start({ call, bills: [RAMESH_BILL] })), 'caller').collected);
  assert.equal(rows['Automatic follow-up'], 'Missed promise');
});

test('the Scribe waits for a summary, then shows its four parts', () => {
  assert.equal(agent(agentBoard(start()), 'scribe').status, 'waiting');
  const call = { billId: 'b-ramesh', contactId: 'ramesh', auto: false, summary: SUMMARY, state: { language: 'hi', ended: true, outcome: 'promised', promisedDate: '2026-11-30', billSent: true } };
  const scribe = agent(agentBoard(start({ call, bills: [RAMESH_BILL] })), 'scribe');
  assert.equal(scribe.status, 'done');
  assert.deepEqual(scribe.collected, [
    ['Intent', 'Promised'], ['Details', '30 November'], ['Tone', 'calm'], ['Next step', 'November 30-ku apram payment varalainna, thirumba call.'],
  ]);
});

test('the Chaser counts the follow-ups due, the bills past 45 days and the complaint drafts ready, on the seed bills', () => {
  const chaser = agent(agentBoard(start({ bills: [...BILLS], contacts: [...CONTACTS] })), 'chaser');
  assert.deepEqual(chaser.collected, [['Follow-up calls due', '1'], ['Past the 45-day limit', '1'], ['Complaint drafts ready', '0']]);
  assert.equal(chaser.status, 'working');
});

test('the Chaser is done when nothing is due', () => {
  const chaser = agent(agentBoard(start({ bills: [], contacts: [] })), 'chaser');
  assert.deepEqual(chaser.collected, [['Follow-up calls due', '0'], ['Past the 45-day limit', '0'], ['Complaint drafts ready', '0']]);
  assert.equal(chaser.status, 'done');
});

// The owner's draft stays full after the read-back (step 'ready'), so a later call must not show the old draft.
const JOHN = { id: 'john', name: 'John', business: 'Metro Retail', city: 'Bengaluru', language: 'en', paused: false, doNotCall: false };
const JOHN_BILL = { id: 'b-john', contactId: 'john', amount: 18000, billDate: '2026-09-15', promisedDate: null, paid: false, disputed: false, language: null, calls: [], promises: [] };
const RAMESH_DRAFT = { ...EMPTY_DRAFT, contactId: 'ramesh', amount: 40000, billDate: '2026-10-12', language: 'hi' };
const johnCall = (ended) => ({
  billId: 'b-john', contactId: 'john', auto: true, autoReason: 'legal_limit', summary: null,
  state: { language: 'en', ended, outcome: null, promisedDate: null, billSent: false },
});
const record = (date, outcome) => ({ time: '', turns: [], summary: { intent: outcome }, date, outcome, promisedDate: null, auto: false });

test('after the read-back, a call about another bill takes the Reader card, not the old draft', () => {
  const state = start({ owner: { step: 'ready', draft: RAMESH_DRAFT }, call: johnCall(false), bills: [RAMESH_BILL, JOHN_BILL], contacts: [RAMESH, JOHN] });
  assert.deepEqual(agent(agentBoard(state), 'reader').collected, [
    ['Buyer', 'John, Metro Retail'], ['Amount', '₹18,000'], ['Bill date', '15 September'], ['Call language', 'English'],
  ]);
});

test('a new note in progress takes the Reader card, even with an old call on the screen', () => {
  const owner = { step: 'collecting', draft: { ...EMPTY_DRAFT, contactId: 'ramesh', amount: 40000 } };
  const reader = agent(agentBoard(start({ owner, call: johnCall(true), bills: [JOHN_BILL], contacts: [RAMESH, JOHN] })), 'reader');
  assert.equal(reader.collected[0][1], 'Ramesh, Sharma Garments');
  assert.equal(reader.status, 'working');
});

test('after the read-back with no call (a refused call), the Reader keeps the draft', () => {
  const reader = agent(agentBoard(start({ owner: { step: 'ready', draft: RAMESH_DRAFT } })), 'reader');
  assert.equal(reader.status, 'done');
  assert.equal(reader.collected[0][1], 'Ramesh, Sharma Garments');
});

test('the Chaser does not count a complaint draft that the owner already approved', () => {
  const ready = { ...JOHN_BILL, calls: [record('2026-11-02', 'vague'), record('2026-11-12', 'call_later')] };
  const approved = { ...ready, complaint: { approvedOn: '2026-11-20' } };
  const count = (bill) => Object.fromEntries(agent(agentBoard(start({ bills: [bill], contacts: [JOHN] })), 'chaser').collected)['Complaint drafts ready'];
  assert.equal(count(ready), '1');
  assert.equal(count(approved), '0');
});

test('agentBoard does not change what it is given, and refuses a state without bills', () => {
  const state = deepFreeze(start({ bills: [{ ...RAMESH_BILL }], chat: [{ who: 'owner', text: 'hi', source: 'text' }] }));
  assert.doesNotThrow(() => agentBoard(state));
  assert.throws(() => agentBoard({ ...start(), bills: 'none' }), TypeError);
});
