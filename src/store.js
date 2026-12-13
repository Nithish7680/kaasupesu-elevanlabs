// Saved data (Round 3, plan item 8): what goes into the browser's storage, and what is trusted on the way back.
// Pure: the page reads and writes localStorage; these functions never touch it, the clock or the network.
// One list of fields per shape drives both directions, so what is saved and what is trusted cannot drift.
// Stored text is put on the page later, so every string is capped and every unknown field is dropped.
import { INTENTS } from './parse.js';
import { VOICE_TONES } from './lines.js';
import { isUpiId } from './upi.js';
import { isRatePercent } from './roi.js';
import { parseInvoiceNo } from './invoice.js';

export const STORE_VERSION = 1;
export const STORE_KEY = 'kaasupesu.round3';

const NAME_MAX = 80; // a name, a label or any other short text
const LINE_MAX = 300; // a transcript line, a line KaasuPesu says, a summary sentence
const NOTE_MAX = 1000; // one message of the owner's note, which can be a long dictated note
const ID_MAX = 120;
const ID_PATTERN = /^[A-Za-z0-9_-]+$/; // safe in an HTML attribute; ids are made by code, never typed
const ISO_DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const LANGUAGES = Object.freeze(['hi', 'ta', 'en']);
const VOICE_LANGUAGES = Object.freeze(LANGUAGES.map((language) => `${language}-IN`));
const PRONOUNS = Object.freeze(['he', 'she', 'they']);
const SPEECH_SOURCES = Object.freeze(['speech', 'text']);
const PAID_SOURCES = Object.freeze(['buyer', 'owner', 'upi']);
const EMPTY_LIST = Object.freeze([]);
const EMPTY_OBJECT = Object.freeze({});

class StoreError extends Error {}
const fail = (path, what) => { throw new StoreError(`${path}: ${what}`); };
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// --- Field types. read(value, path) checks a stored value and throws a StoreError; pick(value) copies an
// --- in-memory value and never throws (a value of the wrong type becomes null, which a later load refuses).

function leaf(isValid, what, fix = (value) => value) {
  return {
    read: (value, path) => (isValid(value) ? fix(value) : fail(path, what)),
    pick: (value) => (isValid(value) ? fix(value) : null),
  };
}

// Cut by characters, not UTF-16 units, so an emoji at the edge is kept whole or dropped whole.
function cutChars(text, max) {
  if (text.length <= max) return text;
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max).join('') : text;
}

function isIsoDay(value) {
  const match = typeof value === 'string' ? ISO_DAY_PATTERN.exec(value) : null;
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const text = (max) => leaf((value) => typeof value === 'string', 'not text', (value) => cutChars(value, max));
const oneOf = (values) => leaf((value) => values.includes(value), `not one of: ${values.join(', ')}`);
const ID = leaf((value) => typeof value === 'string' && value.length <= ID_MAX && ID_PATTERN.test(value),
  'not an id (letters, digits, - and _ only)');
const ISO_DAY = leaf(isIsoDay, 'not an ISO day (YYYY-MM-DD)');
const BOOL = leaf((value) => typeof value === 'boolean', 'not true or false');
const AMOUNT = leaf((value) => typeof value === 'number' && Number.isFinite(value) && value > 0, 'not a positive number');
const SECONDS = leaf((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0, 'not a time in seconds');
const UPI_ID_OR_EMPTY = leaf((value) => value === '' || isUpiId(value), 'not a UPI ID');
const RATE_PERCENT = leaf(isRatePercent, 'not a rate above 0 and up to 100');
// The speech recognizer's score for a message (src/audit.js speechScore), for the Audit tab.
const SCORE = leaf((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1, 'not a speech score from 0 to 1');
// Stored in the form parseInvoiceNo gives: trimmed, one space at most between words, and never empty.
const INVOICE_NO = leaf((value) => { const parsed = parseInvoiceNo(value); return parsed.ok && parsed.value === value; }, 'not an invoice number');

const nullable = (type) => ({
  read: (value, path) => (value === null ? null : type.read(value, path)),
  pick: (value) => (value === null || value === undefined ? null : type.pick(value)),
});

// A field added in Round 3: old fixtures and old saved data lack it, so a missing one reads as `empty`.
const optional = (type, empty) => ({
  read: (value, path) => type.read(value === undefined ? empty : value, path),
  pick: (value) => type.pick(value === undefined ? empty : value),
});

const list = (type) => ({
  read: (value, path) => (Array.isArray(value)
    ? value.map((item, i) => type.read(item, `${path}[${i}]`))
    : fail(path, 'not a list')),
  pick: (value) => (Array.isArray(value) ? value.map((item) => type.pick(item)) : []),
});

// Builds a new object field by field, in the order given; any other field is dropped.
function object(fields) {
  const entries = Object.entries(fields);
  return {
    read: (value, path) => (isObject(value)
      ? Object.fromEntries(entries.map(([key, type]) => [key, type.read(value[key], `${path}.${key}`)]))
      : fail(path, 'not an object')),
    pick: (value) => (isObject(value) ? Object.fromEntries(entries.map(([key, type]) => [key, type.pick(value[key])])) : null),
  };
}

// --- The data shapes -------------------------------------------------------------------------------------

// A line KaasuPesu says (src/lines.js). Owner lines have no gloss.
const LINE = object({
  key: text(NAME_MAX),
  text: text(LINE_MAX),
  gloss: optional(nullable(text(LINE_MAX)), null),
  speak: object({ lang: oneOf(VOICE_LANGUAGES), text: text(LINE_MAX), tone: optional(nullable(oneOf(VOICE_TONES)), null) }),
  fallback: text(LINE_MAX),
});

// Three kinds of turn: KaasuPesu's line, the buyer's reply, and a silence. A recording's URL is never kept.
const TURN_KINDS = {
  agent: object({ who: oneOf(['agent']), line: LINE, at: SECONDS }),
  buyer: object({
    who: oneOf(['buyer']), text: text(LINE_MAX), at: SECONDS,
    source: optional(nullable(oneOf(SPEECH_SOURCES)), null), silent: optional(BOOL, false),
    score: optional(nullable(SCORE), null),
  }),
};
const kindOf = (value) => (isObject(value) && Object.hasOwn(TURN_KINDS, value.who) ? TURN_KINDS[value.who] : null);
const TURN = {
  read: (value, path) => (kindOf(value) ?? fail(path, 'not an agent or buyer turn')).read(value, path),
  pick: (value) => kindOf(value)?.pick(value) ?? null,
};

// One message of the owner's note that started a call: what the owner said, typed or spoken, and its speech score.
const OWNER_MESSAGE = object({
  text: text(NOTE_MAX), source: optional(nullable(oneOf(SPEECH_SOURCES)), null), score: optional(nullable(SCORE), null),
});

const SUMMARY = object({
  intent: oneOf(INTENTS),
  detail: optional(nullable(text(LINE_MAX)), null),
  tone: text(NAME_MAX),
  nextStep: text(LINE_MAX),
  keyMoment: nullable(object({ label: text(NAME_MAX), at: SECONDS })),
  voiceNote: LINE,
});

const CALL_RECORD = object({
  time: text(NAME_MAX),
  turns: list(TURN),
  summary: SUMMARY,
  date: optional(nullable(ISO_DAY), null),
  outcome: optional(nullable(oneOf(INTENTS)), null),
  promisedDate: optional(nullable(ISO_DAY), null),
  auto: optional(BOOL, false),
  ownerNote: optional(list(OWNER_MESSAGE), EMPTY_LIST), // empty for an automatic follow-up
});

const BILL = object({
  id: ID,
  contactId: ID,
  amount: AMOUNT,
  billDate: ISO_DAY,
  promisedDate: nullable(ISO_DAY),
  paid: BOOL,
  disputed: BOOL,
  language: nullable(oneOf(LANGUAGES)),
  calls: list(CALL_RECORD),
  paidDate: optional(nullable(ISO_DAY), null),
  paidSource: optional(nullable(oneOf(PAID_SOURCES)), null),
  promises: optional(list(object({ date: ISO_DAY, madeOn: optional(nullable(ISO_DAY), null) })), EMPTY_LIST),
  complaint: optional(nullable(object({ approvedOn: ISO_DAY })), null),
  invoiceNo: optional(nullable(INVOICE_NO), null),
});

const CONTACT = object({
  id: ID,
  name: text(NAME_MAX),
  business: text(NAME_MAX),
  city: text(NAME_MAX),
  language: oneOf(LANGUAGES),
  phone: nullable(text(NAME_MAX)),
  callName: text(NAME_MAX),
  ownerRef: text(NAME_MAX),
  pronoun: oneOf(PRONOUNS),
  aliases: list(text(NAME_MAX)),
  paused: optional(BOOL, false),
  doNotCall: optional(BOOL, false),
});

const DATA = object({
  today: ISO_DAY,
  bills: list(BILL),
  contacts: list(CONTACT),
  settings: optional(object({
    upiId: optional(UPI_ID_OR_EMPTY, ''),
    borrowRatePercent: optional(nullable(RATE_PERCENT), null), // the owner's own yearly rate, for the ROI meter
  }), EMPTY_OBJECT),
});

// --- Saving and loading ----------------------------------------------------------------------------------

/**
 * The plain object to put in storage: { version, today, bills, contacts, settings }. Never throws.
 * @param {{ today: string, bills: object[], contacts: object[], settings: { upiId: string } }} state
 * @returns {{ version: number, today: string, bills: object[], contacts: object[], settings: { upiId: string } }}
 */
export function toSaved(state) {
  const { today, bills, contacts, settings } = isObject(state) ? state : EMPTY_OBJECT;
  return { version: STORE_VERSION, ...DATA.pick({ today, bills, contacts, settings: isObject(settings) ? settings : undefined }) };
}

/**
 * Reads what came out of storage. Never throws: anything it does not trust gives back the seed and a reason.
 * @param {unknown} raw a JSON string or an object
 * @param {{ today: string, bills: object[], contacts: object[], settings: { upiId: string } }} seed
 * @returns {{ ok: true, data: object } | { ok: false, data: object, reason: string }}
 */
export function fromSaved(raw, seed) {
  try {
    return { ok: true, data: readSaved(raw, seed) };
  } catch (error) {
    return { ok: false, data: seed, reason: reasonOf(error) };
  }
}

function readSaved(raw, seed) {
  if (raw === null || raw === undefined || raw === '') throw new StoreError('nothing saved');
  const value = typeof raw === 'string' ? parseJson(raw) : raw;
  if (!isObject(value)) throw new StoreError('saved data is not an object');
  if (value.version !== STORE_VERSION) throw new StoreError(`saved data has version ${String(value.version)}, not ${STORE_VERSION}`);
  const data = DATA.read(value, 'saved');
  checkToday(data.today, seed?.today);
  checkLinks(data);
  return data;
}

function parseJson(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    throw new StoreError('saved data is not JSON');
  }
}

// The demo's date only moves forward: a saved date before the seed's is not ours.
function checkToday(today, seedToday) {
  if (isIsoDay(seedToday) && today < seedToday) {
    throw new StoreError(`saved.today: ${today} is earlier than the seed's ${seedToday}`);
  }
}

function checkLinks({ bills, contacts }) {
  const contactIds = new Set(contacts.map((contact) => contact.id));
  if (contactIds.size !== contacts.length) throw new StoreError('saved.contacts: a contact id repeats');
  if (new Set(bills.map((bill) => bill.id)).size !== bills.length) throw new StoreError('saved.bills: a bill id repeats');
  const orphan = bills.findIndex((bill) => !contactIds.has(bill.contactId));
  if (orphan >= 0) throw new StoreError(`saved.bills[${orphan}].contactId: the contact ${bills[orphan].contactId} is missing`);
}

function reasonOf(error) {
  if (error instanceof StoreError) return error.message;
  return `saved data could not be read: ${error instanceof Error ? error.message : 'unknown error'}`;
}
