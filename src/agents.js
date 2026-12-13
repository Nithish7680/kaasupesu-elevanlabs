// The Agents tab: five agents that gather the information for one chase, and for each one what it has collected so
// far, what it runs on, and what happens when it fails. The board is read from the state the screen already holds:
// it adds no data and calls no AI. Pure: no clock, no network, and no change to any argument.
//
// The five fixed strings of META are not spoken by KaasuPesu; they only describe the pipeline on the screen.
import { INTENT_LABELS, OWNER, dayMonth, rupees } from './lines.js';
import { dueFollowUps } from './followups.js';
import { billStats } from './stats.js';
import { complaintReady } from './complaint.js';

export const AGENT_IDS = Object.freeze(['listener', 'reader', 'caller', 'scribe', 'chaser']);

const HEARD_MAX = 80; // characters of the last message shown
const LANGUAGE_NAMES = Object.freeze({ hi: 'Hindi', ta: 'Tamil', en: 'English' });
// Why KaasuPesu called again by itself (the reasons of src/followups.js), as short labels.
const FOLLOW_UP_LABELS = Object.freeze({
  missed_promise: 'Missed promise', callback: 'Callback asked', no_date: 'No date given', legal_limit: 'Past 45 days',
});

const META = Object.freeze({
  listener: {
    name: 'Listener', job: "Hears the owner's note",
    fallback: 'If speech fails twice, a text box opens. Typed text always works.',
  },
  reader: {
    name: 'Reader', job: 'Reads the note into bill details',
    fallback: 'If GPT fails, the built-in rules read the note. Code checks every detail again.',
  },
  caller: {
    name: 'Caller', job: 'Phones the buyer in their language',
    fallback: "If the voice fails, the browser's voice speaks. The call is simulated here.",
  },
  scribe: {
    name: 'Scribe', job: 'Writes the summary for the owner',
    fallback: 'No model writes it. Fixed Tanglish lines fill the card.',
  },
  chaser: {
    name: 'Chaser', job: 'Plans the next step',
    fallback: 'Plain rules decide. No AI is in this step.',
  },
});

const cut = (text) => (text.length > HEARD_MAX ? `${text.slice(0, HEARD_MAX)}…` : text);
const fullName = (contact) => [contact?.name, contact?.business].filter(Boolean).join(', ');
const idleAgent = (runsOn) => ({ status: 'waiting', runsOn, collected: [], needs: null });

function listener({ chat, config }) {
  const runsOn = config.stt === 'elevenlabs' ? 'ElevenLabs Scribe API' : config.stt ? 'Wispr Flow API' : 'Wispr Flow app or the browser speech';
  const heard = chat.filter((item) => item?.who === 'owner');
  const last = heard.at(-1);
  if (!last) return idleAgent(runsOn);
  return {
    status: 'done',
    runsOn,
    needs: null,
    collected: [
      ['Messages heard', String(heard.length)],
      ['Last heard', cut(String(last.text ?? ''))],
      ['Heard as', last.source === 'speech' ? 'voice' : 'typed'],
    ],
  };
}

const hasDraftData = (d) => Boolean(d.contactId || d.newContact || d.unknownName || d.amount != null || d.billDate);

const NOTE_DONE_STEPS = Object.freeze(['idle', 'ready']); // the owner conversation is not reading a note

function draftSubject({ owner, contacts }) {
  const draft = owner?.draft ?? {};
  if (!hasDraftData(draft)) return null;
  const contact = draft.newContact?.id === draft.contactId && draft.contactId ? draft.newContact : contacts.find((c) => c?.id === draft.contactId);
  return {
    buyer: contact ? fullName(contact) : (draft.unknownName ?? null),
    amount: draft.amount,
    billDate: draft.billDate,
    language: contact ? (draft.language ?? contact.language) : draft.language,
  };
}

function callSubject({ call, bills, contacts }) {
  const bill = call ? bills.find((b) => b?.id === call.billId) : null;
  const contact = call ? contacts.find((c) => c?.id === call.contactId) : null;
  if (!bill || !contact) return null;
  return { buyer: fullName(contact), amount: bill.amount, billDate: bill.billDate, language: call.state?.language ?? bill.language ?? contact.language };
}

// What the Reader shows: the note while the owner is still giving it, else the bill of the call on the screen. The
// draft stays full after the read-back (step 'ready'), so a later call about another bill must win over it.
function readerSubject(state) {
  const noteInProgress = !NOTE_DONE_STEPS.includes(state.owner?.step ?? 'idle');
  const fromDraft = draftSubject(state);
  const fromCall = callSubject(state);
  return noteInProgress ? (fromDraft ?? fromCall) : (fromCall ?? fromDraft);
}

function reader(state) {
  const runsOn = state.config.llm ? 'GPT reading, checked by the rules' : 'Built-in rules';
  const subject = readerSubject(state);
  if (!subject) return idleAgent(runsOn);
  const rows = [
    ['Buyer', subject.buyer],
    ['Amount', subject.amount != null ? `₹${rupees(subject.amount)}` : null],
    ['Bill date', subject.billDate ? dayMonth(subject.billDate) : null],
    ['Call language', LANGUAGE_NAMES[subject.language] ?? null],
  ].filter(([, value]) => value);
  // A call needs the buyer, the amount and the bill date; the language falls back to the buyer's own.
  const missing = [['Buyer', 'the buyer'], ['Amount', 'the amount'], ['Bill date', 'the bill date']]
    .filter(([label]) => !rows.some(([key]) => key === label)).map(([, phrase]) => phrase);
  return { status: missing.length ? 'working' : 'done', runsOn, collected: rows, needs: missing.length ? missing.join(', ') : null };
}

function caller({ call, config }) {
  const runsOn = `Simulated call · ${config.tts ? 'ElevenLabs voice' : 'browser voice'} · ${config.llm ? 'GPT labels replies' : 'rules label replies'}`;
  if (!call) return idleAgent(runsOn);
  const s = call.state ?? {};
  const rows = [
    ['Call language', LANGUAGE_NAMES[s.language] ?? null],
    ['Automatic follow-up', call.auto ? (FOLLOW_UP_LABELS[call.autoReason] ?? 'Yes') : null],
    ['Reply type', s.outcome ? INTENT_LABELS[s.outcome] : null],
    ['Promised date', s.promisedDate ? dayMonth(s.promisedDate) : null],
    ['Bill sent', s.billSent ? 'Yes' : null],
  ].filter(([, value]) => value);
  return { status: s.ended ? 'done' : 'working', runsOn, collected: rows, needs: null };
}

function scribe({ call }) {
  const runsOn = 'Fixed lines';
  const summary = call?.summary;
  if (!summary) return idleAgent(runsOn);
  return {
    status: 'done',
    runsOn,
    needs: null,
    collected: [
      ['Intent', INTENT_LABELS[summary.intent]],
      ['Details', summary.detail || 'None'],
      ['Tone', summary.tone],
      ['Next step', summary.nextStep],
    ],
  };
}

// The Chaser looks at every bill, not only the one in the call.
function chaser({ bills, contacts, today }) {
  const due = dueFollowUps(bills, contacts, today).length;
  const pastLimit = billStats(bills, today).pastLegal;
  // A draft the owner already approved waits for nothing more from the owner, so it is not counted.
  const ready = bills.filter((bill) => !bill.complaint
    && complaintReady({ bill, contact: contacts.find((c) => c?.id === bill.contactId), owner: OWNER, today }).ready).length;
  return {
    status: due > 0 || ready > 0 ? 'working' : 'done',
    runsOn: 'Rules',
    needs: null,
    collected: [['Follow-up calls due', String(due)], ['Past the 45-day limit', String(pastLimit)], ['Complaint drafts ready', String(ready)]],
  };
}

const AGENTS = Object.freeze({ listener, reader, caller, scribe, chaser });

/**
 * @param {{ chat: object[], owner: object, call: object|null, bills: object[], contacts: object[],
 *           config: { stt: false | true | 'wispr' | 'elevenlabs', tts: boolean, llm: boolean }, today: string }} state
 * @returns {{ id: string, name: string, job: string, status: 'waiting'|'working'|'done', runsOn: string,
 *             fallback: string, collected: string[][], needs: string|null }[]}
 */
export function agentBoard(state) {
  if (!state || typeof state !== 'object') throw new TypeError('agentBoard needs the screen state');
  for (const key of ['chat', 'bills', 'contacts']) {
    if (!Array.isArray(state[key])) throw new TypeError(`${key} must be a list`);
  }
  return AGENT_IDS.map((id) => ({ id, ...META[id], ...AGENTS[id](state) }));
}
