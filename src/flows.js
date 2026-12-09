// The two conversations as pure decision functions: ownerStep (the owner's note) and callStep (the call).
// Each takes the current state and one input, and returns a new state plus the lines to say. Nothing here
// mutates its arguments, talks to the network or reads the clock, so the tests can drive every path.
import { ownerLines, ownerNextStep, buyerLine, rupees, dayMonth, monthDay } from './lines.js';
import {
  INTENTS, extractOwnerNote, findContact, findDate, classifyConfirm, classifyReply, parseAmount,
  soundAlike, matchChoice, digitsIn, groupDigits, daysBetween, isPlausiblePromise, isStopRequest, findOwnerCommand, asksForCall,
} from './parse.js';

export const LEGAL_DAYS = 45;
const MAX_FAILED_RECORDINGS = 2; // "After two failures, show a text box."
const MAX_UNCLEAR = 2; // "after two unclear replies ..."
const MAX_SILENCES = 2; // "... or two eight-second silences"
const MIN_PHONE_DIGITS = 10;
const FREE_TEXT_LIMIT = 80;
const TONES = ['calm', 'annoyed', 'unsure'];

const result = (state, replies, events = []) => ({ state, replies, events });
const clip = (text) => String(text ?? '').trim().slice(0, FREE_TEXT_LIMIT);

// --- The owner's note -----------------------------------------------------------------------------

function emptyDraft() {
  return {
    contactId: null, newContact: null, unknownName: null, phone: null,
    amount: null, amountHeard: false, amountConfirmed: false, billDate: null, language: null,
  };
}

export function initialOwnerState() {
  return { step: 'idle', draft: emptyDraft(), failures: 0, textBoxRequired: false, command: null };
}

// input: { kind: 'utterance', text, source: 'speech' | 'text', extracted? } or { kind: 'silence' }
// ctx: { contacts, owner, today, bills }; bills (default none) are needed only to mark one paid.
export function ownerStep(state, input, ctx) {
  const text = String(input.text ?? '').trim();
  if (input.kind === 'silence' || !text) return failedRecording(state);
  const live = { ...state, failures: 0, textBoxRequired: false };
  const said = { ...input, text };
  switch (state.step) {
    case 'askNumber': return onNumber(live, said, ctx);
    case 'confirmNumber': return onNumberAnswer(live, said, ctx);
    case 'choosingAmount': return onAmountChoice(live, said, ctx);
    case 'confirming': return onReadBackAnswer(live, said, ctx);
    case 'correcting': return onCorrection(live, said, ctx);
    case 'choosingBill': return onBillChoice(live, said, ctx);
    case 'confirmingCommand': return onCommandAnswer(live, said, ctx);
    default: return onNote(live, said, ctx);
  }
}

function failedRecording(state) {
  const failures = state.failures + 1;
  if (failures >= MAX_FAILED_RECORDINGS) {
    return result({ ...state, failures, textBoxRequired: true }, [ownerLines.typeInstead()]);
  }
  return result({ ...state, failures }, [ownerLines.notHeard()]);
}

function onNote(state, input, ctx) {
  const command = findOwnerCommand(input.text, ctx.contacts, ctx.today);
  if (command) return startCommand({ ...state, draft: emptyDraft() }, command, ctx); // a half-made note is dropped
  const base = state.step === 'ready' ? emptyDraft() : state.draft;
  const draft = mergeFields(base, readFields(input, ctx), input.source);
  return askNext({ ...state, draft }, ctx);
}

// Model fields (keyed path) win where present; the rules fill the gaps. Code re-resolves everything.
function readFields(input, ctx) {
  const rules = extractOwnerNote(input.text, ctx.contacts, ctx.today, ctx.owner.business);
  if (!input.extracted) return rules;
  const model = fromModel(input.extracted, ctx);
  return Object.fromEntries(Object.entries(rules).map(([key, value]) => [key, model[key] ?? value]));
}

function fromModel(x, ctx) {
  const contact = findContact(`${x.contactName ?? ''} ${x.business ?? ''}`, ctx.contacts);
  return {
    contactId: contact?.id ?? null,
    unknownName: contact ? null : (x.business || x.contactName || null),
    amount: Number.isInteger(x.amount) && x.amount > 0 ? x.amount : null,
    billDate: x.billDateText ? findDate(x.billDateText, ctx.today, 'past') : null,
    language: ['hi', 'ta', 'en'].includes(x.language) ? x.language : null,
  };
}

function mergeFields(draft, fields, source) {
  const amountChanged = fields.amount != null && fields.amount !== draft.amount;
  const contactId = fields.contactId ?? draft.contactId;
  return {
    ...draft,
    contactId,
    unknownName: contactId ? null : (fields.unknownName ?? draft.unknownName),
    amount: fields.amount ?? draft.amount,
    amountHeard: amountChanged ? source === 'speech' : draft.amountHeard,
    amountConfirmed: amountChanged ? false : draft.amountConfirmed,
    billDate: fields.billDate ?? draft.billDate,
    language: fields.language ?? draft.language,
  };
}

// Ask only for what is missing; then the sound-alike choice (heard amounts only); then the read-back.
function askNext(state, ctx) {
  const d = state.draft;
  if (!d.contactId && !d.unknownName) return result({ ...state, step: 'collecting' }, [ownerLines.askContact()]);
  if (!d.contactId) return result({ ...state, step: 'askNumber' }, [ownerLines.askNumber(d.unknownName)]);
  if (d.amount == null) return result({ ...state, step: 'collecting' }, [ownerLines.askAmount()]);
  if (!d.billDate) return result({ ...state, step: 'collecting' }, [ownerLines.askBillDate()]);
  const other = soundAlike(d.amount);
  if (d.amountHeard && other && !d.amountConfirmed) {
    return result({ ...state, step: 'choosingAmount' }, [ownerLines.amountChoice(d.amount, other)]);
  }
  return result({ ...state, step: 'confirming' }, [ownerLines.readBack(readBackView(d, ctx))]);
}

function contactFor(d, ctx) {
  return d.newContact?.id === d.contactId ? d.newContact : ctx.contacts.find((c) => c.id === d.contactId);
}

function readBackView(d, ctx) {
  const contact = contactFor(d, ctx);
  return {
    business: contact.business, contactName: contact.name, amount: d.amount, billDate: d.billDate,
    language: d.language ?? contact.language,
  };
}

// Digits win ("ph no 98400 12345" is a number). Otherwise naming a saved contact switches to it, and "illa"
// goes back to who to call.
function onNumber(state, input, ctx) {
  const digits = digitsIn(input.text);
  if (digits.length >= MIN_PHONE_DIGITS) {
    return result(
      { ...state, step: 'confirmNumber', draft: { ...state.draft, phone: digits } },
      [ownerLines.readDigits(groupDigits(digits))],
    );
  }
  const contact = findContact(input.text, ctx.contacts);
  if (contact) return askNext({ ...state, draft: { ...state.draft, contactId: contact.id, unknownName: null } }, ctx);
  if (classifyConfirm(input.text) === 'no') return askNext({ ...state, draft: { ...state.draft, unknownName: null } }, ctx);
  return result(state, [ownerLines.askNumber(state.draft.unknownName)]);
}

function onNumberAnswer(state, input, ctx) {
  const digits = digitsIn(input.text);
  if (digits.length >= MIN_PHONE_DIGITS) {
    return result({ ...state, draft: { ...state.draft, phone: digits } }, [ownerLines.readDigits(groupDigits(digits))]);
  }
  const answer = classifyConfirm(input.text);
  if (answer === 'no') {
    return result({ ...state, step: 'askNumber', draft: { ...state.draft, phone: null } }, [ownerLines.askNumber(state.draft.unknownName)]);
  }
  if (answer !== 'yes') return result(state, [ownerLines.readDigits(groupDigits(state.draft.phone))]);
  const contact = newContact(state.draft);
  const next = askNext({ ...state, draft: { ...state.draft, contactId: contact.id, newContact: contact, unknownName: null } }, ctx);
  return { ...next, events: [{ type: 'contactCreated', contact }, ...next.events] };
}

// A new contact is called in English until the owner says otherwise at the read-back.
function newContact(d) {
  const name = d.unknownName;
  return {
    id: `c-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, business: name, city: '',
    language: d.language ?? 'en', phone: d.phone, callName: name, ownerRef: name, pronoun: 'they',
    aliases: [name.toLowerCase()],
  };
}

// Any amount said here is the owner's answer; "forty" or "fourteen" picks one; "illa" asks for the amount again.
function onAmountChoice(state, input, ctx) {
  const heard = state.draft.amount;
  const other = soundAlike(heard);
  const chosen = parseAmount(input.text)?.value ?? matchChoice(input.text, [heard, other]);
  if (chosen != null) return askNext({ ...state, draft: { ...state.draft, amount: chosen, amountConfirmed: true } }, ctx);
  if (classifyConfirm(input.text) === 'no') {
    return result({ ...state, step: 'collecting', draft: { ...state.draft, amount: null, amountHeard: false } }, [ownerLines.askAmount()]);
  }
  return result(state, [ownerLines.amountChoice(heard, other)]);
}

const DRAFT_FIELDS = ['contactId', 'unknownName', 'amount', 'billDate', 'language'];
const hasChanged = (draft, before) => DRAFT_FIELDS.some((key) => draft[key] !== before[key]);

// A correction in the answer ("Hindi-la call pannu") is applied and read back first: "pannu" alone counts as a yes,
// and would call in the old language. Naming the language already read back ("ஹிந்தியில் call பண்ணுவியா?" at a
// Hindi read-back) is not a correction, so its yes counts.
function onReadBackAnswer(state, input, ctx) {
  const fields = readFields(input, ctx);
  const sameLanguage = fields.language === readBackView(state.draft, ctx).language;
  const draft = mergeFields(state.draft, sameLanguage ? { ...fields, language: null } : fields, input.source);
  if (hasChanged(draft, state.draft)) return askNext({ ...state, draft }, ctx);
  const answer = classifyConfirm(input.text);
  if (answer === 'no') return result({ ...state, step: 'correcting' }, [ownerLines.whatToChange()]);
  const view = readBackView(state.draft, ctx);
  // Restating the language already read back ("ரமேஷுக்கு ஹிந்தி.") confirms it; "hmm" is asked again.
  if (answer !== 'yes' && !sameLanguage) return result(state, [ownerLines.readBack(view)]);
  const d = state.draft;
  const bill = {
    id: `b-${d.contactId}-${d.billDate}`, contactId: d.contactId, amount: d.amount, billDate: d.billDate,
    promisedDate: null, paid: false, disputed: false, language: view.language, calls: [],
    paidDate: null, paidSource: null, promises: [], complaint: null,
  };
  return result({ ...state, step: 'ready' }, [ownerLines.calling(view.contactName)], [{ type: 'billReady', bill }]);
}

function onCorrection(state, input, ctx) {
  const draft = mergeFields(state.draft, readFields(input, ctx), input.source);
  if (!hasChanged(draft, state.draft)) return result(state, [ownerLines.whatToChange()]);
  return askNext({ ...state, draft }, ctx);
}

// --- The owner's commands: mark a bill paid, pause or resume calls. Read by the rules only. ----------

const openBills = (contactId, ctx) => (ctx.bills ?? []).filter((b) => b.contactId === contactId && !b.paid);
const contactById = (id, ctx) => ctx.contacts.find((c) => c.id === id);
const afterCommand = (state) => ({ ...state, step: 'idle', command: null });

function startCommand(state, { type, contact }, ctx) {
  const idle = afterCommand(state);
  if (!contact) return result(idle, [ownerLines.commandNoContact()]);
  if (type === 'resumeCalls' && contact.doNotCall) return result(idle, [ownerLines.askedNotToCall(contact)]);
  if (type !== 'markPaid') return confirmCommand(idle, { type, contactId: contact.id }, ctx);
  const open = openBills(contact.id, ctx);
  if (!open.length) return result(idle, [ownerLines.noOpenBill(contact.name)]);
  if (open.length === 1) return confirmCommand(idle, { type, contactId: contact.id, billId: open[0].id }, ctx);
  const command = { type, contactId: contact.id, billIds: open.map((b) => b.id) };
  return result({ ...idle, step: 'choosingBill', command }, [ownerLines.whichBill(contact.name, open)]);
}

const confirmCommand = (state, command, ctx) => result({ ...state, step: 'confirmingCommand', command }, [commandReadBack(command, ctx)]);

function commandReadBack(command, ctx) {
  const contact = contactById(command.contactId, ctx);
  if (command.type === 'pauseCalls') return ownerLines.confirmPause(contact.name);
  if (command.type === 'resumeCalls') return ownerLines.confirmResume(contact.name);
  const bill = ctx.bills.find((b) => b.id === command.billId);
  return ownerLines.confirmPaid(contact.business, bill.amount, bill.billDate);
}

// The owner names the bill by its amount or its date; "illa" cancels; anything else asks again.
function onBillChoice(state, input, ctx) {
  const { contactId, billIds } = state.command;
  const open = openBills(contactId, ctx).filter((b) => billIds.includes(b.id));
  const amount = parseAmount(input.text)?.value;
  const date = findDate(input.text, ctx.today, 'past');
  const picked = amount || date ? open.filter((b) => (!amount || b.amount === amount) && (!date || b.billDate === date)) : [];
  const same = picked.length > 1 && picked.every((b) => b.amount === picked[0].amount && b.billDate === picked[0].billDate);
  if (picked.length === 1 || same) return confirmCommand(state, { type: 'markPaid', contactId, billId: picked[0].id }, ctx);
  if (classifyConfirm(input.text) === 'no') return result(afterCommand(state), [ownerLines.commandCancelled()]);
  return result(state, [ownerLines.whichBill(contactById(contactId, ctx).name, open)]);
}

// As at the read-back, "hmm" is asked again and a no cancels. Saying the same command again is a yes: "Priya-ku call
// panna vendaam" holds a no-word, and would otherwise cancel the pause it asks for. Asking for a call ("call pannu" holds
// a yes-word) is not a yes to a pause or a paid mark: it is asked again.
function onCommandAnswer(state, input, ctx) {
  const { command } = state;
  const again = findOwnerCommand(input.text, ctx.contacts, ctx.today);
  const restated = again?.type === command.type && again.contact?.id === command.contactId;
  const contrary = command.type !== 'resumeCalls' && asksForCall(input.text);
  const answer = restated ? 'yes' : (contrary ? 'unclear' : classifyConfirm(input.text));
  if (answer === 'no') return result(afterCommand(state), [ownerLines.commandCancelled()]);
  if (answer !== 'yes') return result(state, [commandReadBack(command, ctx)]);
  const [line, event] = COMMAND_DONE[command.type](contactById(command.contactId, ctx), command, ctx.today);
  return result(afterCommand(state), [line], [event]);
}

const COMMAND_DONE = {
  pauseCalls: (c) => [ownerLines.callsPaused(c.name), { type: 'pauseCalls', contactId: c.id }],
  resumeCalls: (c) => [ownerLines.callsResumed(c.name), { type: 'resumeCalls', contactId: c.id }],
  markPaid: (c, { billId }, today) => [ownerLines.markedPaid(c.business), { type: 'markPaid', billId, paidDate: today, source: 'owner' }],
};

// --- The call -------------------------------------------------------------------------------------

function callVars(ctx) {
  return {
    callName: ctx.contact.callName ?? ctx.contact.name, owner: ctx.owner.business, city: ctx.owner.city,
    amount: rupees(ctx.bill.amount), day: dayMonth(ctx.bill.billDate),
  };
}

export function legalLineApplies(bill, owner, today) {
  const covered = owner.udyamRegistered && ['micro', 'small'].includes(owner.size)
    && ['manufacturer', 'service'].includes(owner.kind);
  return covered && daysBetween(bill.billDate, today) > LEGAL_DAYS;
}

// ctx: { bill, contact, owner, today }
export function startCall(ctx) {
  const language = ctx.bill.language ?? ctx.contact.language;
  const vars = callVars(ctx);
  const say = (key, extra = {}) => buyerLine(key, language, { ...vars, ...extra });
  const missed = ctx.bill.promisedDate && ctx.bill.promisedDate < ctx.today
    ? [say('missedPromise', { date: dayMonth(ctx.bill.promisedDate) })] : [];
  const legal = legalLineApplies(ctx.bill, ctx.owner, ctx.today) ? [say('legal')] : [];
  const state = {
    phase: 'awaitDate', language, vagueAsked: false, unclear: 0, silences: 0, outcome: null, promisedDate: null,
    reason: '', reference: '', callback: '', tone: 'calm', billSent: false, ended: false, keyMoment: null,
  };
  return { state, replies: [say('greeting'), ...missed, ...legal, say('askDate')] };
}

// input: { kind: 'reply', text, at, classified? } or { kind: 'silence', at }. `at` is seconds into the call.
export function callStep(state, input, ctx) {
  if (state.ended) return { state, replies: [] };
  const vars = callVars(ctx);
  const say = (key, extra = {}) => buyerLine(key, state.language, { ...vars, ...extra });
  const text = String(input.text ?? '').trim();
  if (input.kind === 'silence' || !text) return onSilence(state, input.at, say);
  const live = { ...state, silences: 0 }; // only silences in a row end the call
  // "Don't call me again" ends the call in any phase, whatever a model labels it: at "When should I call back?" it
  // would otherwise be stored and said back as the time.
  if (isStopRequest(text, ctx.today)) return stopCalling(live, classifyReply(text, ctx.today), text, input.at, say);
  switch (state.phase) {
    case 'awaitBillOffer': return onBillOffer(live, text, say);
    case 'awaitPaidReference': return endCall({ ...live, reference: clip(text) }, [say('willTellOwner'), say('thanks')]);
    case 'awaitCallbackTime': return endCall({ ...live, callback: clip(text) }, [say('callbackBooked', { when: clip(text) }), say('thanks')]);
    case 'awaitPaymentContact': return endCall({ ...live, reason: clip(text) }, [say('thanks')]);
    default: return onDateAnswer(live, { ...input, text }, ctx.today, say);
  }
}

const endCall = (state, replies) => ({ state: { ...state, phase: 'ended', ended: true }, replies });
const moment = (label, at) => ({ label, at: Math.max(0, Math.round(Number(at) || 0)) });

function onSilence(state, at, say) {
  const silences = state.silences + 1;
  if (silences < MAX_SILENCES) return { state: { ...state, silences }, replies: [say('notCaught')] };
  if (state.outcome) return endCall({ ...state, silences }, [say('thanks')]);
  return endCall({ ...state, silences, outcome: 'unclear', keyMoment: moment('No answer', at) }, [say('callBackLater')]);
}

// The model proposes a label; code checks it against the eight and re-resolves the date itself.
function readReply(input, today) {
  const model = input.classified;
  if (!model || !INTENTS.includes(model.intent)) return classifyReply(input.text, today);
  const tone = TONES.includes(model.tone) ? model.tone : 'calm';
  if (model.intent !== 'promised') {
    const reason = clip(model.reason) || (model.intent === 'dispute' ? clip(input.text) : '');
    return { intent: model.intent, date: null, reason, tone };
  }
  const date = findDate(model.dateText || input.text, today, 'future');
  return isPlausiblePromise(date, today)
    ? { intent: 'promised', date, reason: '', tone }
    : { intent: 'vague', date: null, reason: '', tone };
}

function onDateAnswer(state, input, today, say) {
  const reading = readReply(input, today);
  const next = { ...state, tone: reading.tone };
  const at = input.at;
  switch (reading.intent) {
    case 'promised':
      return {
        state: { ...next, phase: 'awaitBillOffer', outcome: 'promised', promisedDate: reading.date, keyMoment: moment('Promise', at) },
        replies: [say('confirmPromise', { date: dayMonth(reading.date) }), say('offerBill')],
      };
    case 'vague':
      if (!state.vagueAsked) return { state: { ...next, vagueAsked: true }, replies: [say('askDateAgain')] };
      return endCall({ ...next, outcome: 'vague', keyMoment: moment('No date', at) }, [say('noDate'), say('thanks')]);
    case 'paid':
      return { state: { ...next, phase: 'awaitPaidReference', outcome: 'paid', keyMoment: moment('Says paid', at) }, replies: [say('askPaidRef')] };
    case 'dispute':
      return endCall({ ...next, outcome: 'dispute', reason: reading.reason, keyMoment: moment('Dispute', at) }, [say('willTellOwner'), say('thanks')]);
    case 'call_later':
      return { state: { ...next, phase: 'awaitCallbackTime', outcome: 'call_later', keyMoment: moment('Call later', at) }, replies: [say('askWhenLater')] };
    case 'wrong_person':
      return { state: { ...next, phase: 'awaitPaymentContact', outcome: 'wrong_person', keyMoment: moment('Wrong person', at) }, replies: [say('wrongPerson')] };
    case 'stop_calling': return stopCalling(next, reading, input.text, at, say);
    default: {
      const unclear = state.unclear + 1;
      if (unclear < MAX_UNCLEAR) return { state: { ...next, unclear }, replies: [say('notCaught')] };
      return endCall({ ...next, unclear, outcome: 'unclear', keyMoment: moment('Unclear', at) }, [say('callBackLater')]);
    }
  }
}

// An apology, a word that the owner will be told, and the end of the call. It overrides an earlier outcome; a date
// already promised stays in the state, so the bill keeps it.
function stopCalling(state, reading, text, at, say) {
  const reason = clip(reading.reason) || clip(text);
  const stopped = { ...state, tone: reading.tone, outcome: 'stop_calling', reason, keyMoment: moment('Asked not to call', at) };
  return endCall(stopped, [say('stopCalling'), say('thanks')]);
}

// Never send the bill without a clear yes.
function onBillOffer(state, text, say) {
  if (classifyConfirm(text) === 'yes') return endCall({ ...state, billSent: true }, [say('billSent'), say('thanks')]);
  return endCall(state, [say('thanks')]);
}

// --- After the call -------------------------------------------------------------------------------

const DETAIL = {
  promised: (s) => dayMonth(s.promisedDate),
  call_later: (s) => s.callback,
  paid: (s) => s.reference,
};

export function summarizeCall(state, ctx) {
  const outcome = state.outcome ?? 'unclear';
  const details = {
    ref: ctx.contact.ownerRef ?? ctx.contact.name,
    pronoun: ctx.contact.pronoun ?? 'they',
    date: state.promisedDate ? monthDay(state.promisedDate) : '',
    when: state.callback,
    billSent: state.billSent,
  };
  return {
    intent: outcome,
    detail: (DETAIL[outcome] ?? ((s) => s.reason))(state),
    tone: state.tone,
    nextStep: ownerNextStep(outcome, details),
    keyMoment: state.keyMoment,
    voiceNote: ownerLines.voiceNote(outcome, details),
  };
}

// record.date (the call's ISO day) dates a promise or a buyer's "paid"; a Round 2 record has none.
export function applyCallOutcome(bill, state, record) {
  const promise = state.promisedDate ? [{ date: state.promisedDate, madeOn: record.date ?? null }] : [];
  const buyerPaid = state.outcome === 'paid' && !bill.paid; // an earlier "paid", the owner's included, is kept
  return {
    ...bill,
    promisedDate: state.promisedDate ?? bill.promisedDate,
    paid: bill.paid || state.outcome === 'paid',
    disputed: bill.disputed || state.outcome === 'dispute',
    calls: [...bill.calls, record],
    promises: [...(bill.promises ?? []), ...promise],
    paidDate: buyerPaid ? record.date ?? null : bill.paidDate ?? null,
    paidSource: buyerPaid ? 'buyer' : bill.paidSource ?? null,
  };
}

export function billStatus(bill, today) {
  if (bill.paid) return 'Paid';
  if (bill.disputed) return 'Disputed';
  if (bill.promisedDate) return bill.promisedDate >= today ? 'Promised' : 'Missed';
  return daysBetween(bill.billDate, today) > LEGAL_DAYS ? 'Past 45 days' : 'Waiting';
}

export function formatOffset(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
