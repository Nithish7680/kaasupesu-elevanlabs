// The KaasuPesu screen: owner chat, call simulator and bills. Vanilla JS over the same pure modules the tests
// drive (src/flows.js). App data is never mutated: update() swaps in a new object and re-renders.
// Device handles (microphone, recorder), the dictation timer, the text kept in the two boxes and the count of demo
// resets are the only mutable pieces here, by necessity. The demo keeps its own date, app.today: it starts at TODAY
// and moves only by the demo controls, never by the system clock. What the phones show is drawn by the views in
// public/ui/; the voice, the layout and the themes live there too.
import { TODAY, OWNER, CONTACTS, BILLS, ownerLines, rupees, dayMonth, shortDate } from '/src/lines.js';
import { addDays } from '/src/parse.js';
import { WAV_RATE, encodeWav } from '/src/audio.js';
import { initialOwnerState, ownerStep, startCall, callStep, summarizeCall, applyCallOutcome } from '/src/flows.js';
import { mayCall, dueFollowUps, followUpDue } from '/src/followups.js';
import { markPaid, setPaused, applyContactOutcome, setInvoiceNo } from '/src/actions.js';
import { isUpiId } from '/src/upi.js';
import { parseRatePercent } from '/src/roi.js';
import { parseInvoiceNo } from '/src/invoice.js';
import { esc, initials, clockNow } from '/ui/parts.js';
import { postJson, postAudio } from '/ui/net.js';
import { connectVoice, speakAll, ttsUrl, playTurns } from '/ui/voice.js';
import { initLayout, initTheme, initNav, initStory } from '/ui/theme.js';
import { renderOwner, renderSteps } from '/ui/owner-view.js';
import { renderBuyer, buyerLabel } from '/ui/buyer-view.js';
import { renderBills } from '/ui/bills-view.js';
import { renderAudit } from '/ui/audit-view.js';
import { renderSettings } from '/ui/settings-view.js';
import { renderContacts } from '/ui/contacts-view.js';
import { renderDashboard } from '/ui/dashboard-view.js';
import { ownerBrief, briefKey } from '/src/dashboard.js';
import { BILL_FILTERS, CONTACT_LANGUAGES, CONTACT_STATES } from '/src/groups.js';
import { addSampleData } from '/src/sample.js';
import { PERIOD_IDS, OUTCOME_IDS } from '/src/audit-filters.js';
import { parseContactLine, newContact, importContacts } from '/src/contact-entry.js';
import { speechScore, nextOwnerNote } from '/src/audit.js';
import { loadSaved, saveState, clearSaved } from '/ui/save.js';

const MIN_RECORDING_MS = 1000; // a recording under one second counts as a failed one
const TOAST_MS = 4000;
const WA_NOTICE_MS = 6000; // how long the WhatsApp notification stays on the buyer's phone
const DICTATION_SEND_MS = 800; // Wispr Flow puts its transcript in the box in one go; send it once it has settled
// Typing adds one character per input event; a dictation app such as Wispr Flow inserts the whole transcript at once.
const DICTATED_INPUTS = new Set(['insertFromPaste', 'insertFromDrop', 'insertReplacementText']);
const ASKED_MAX_CHARS = 300; // the server's limit for the question sent to Wispr as context
const FREE_TEXT_STEPS = new Set(['idle', 'collecting', 'correcting', 'ready']);
const WEEK_DAYS = 7; // what the "+1 week" demo control adds
// What is saved in this browser, and what a first visit (or a reset) starts from.
const SAVED_FIELDS = ['today', 'bills', 'contacts', 'settings'];
// The demo starts with the 12 sample buyers. The browser checks open the page with ?sample=0, so they start from the
// three buyers of the Activity 2 script, as the Round 2 demo did.
const WITH_SAMPLES = new URLSearchParams(location.search).get('sample') !== '0';
const JUMP_TABS = Object.freeze(['bills', 'audit']); // where a buyer's jump buttons on Contacts lead
const EMPTY_FORM = Object.freeze({ name: '', business: '', city: '', language: 'en', phone: '', heard: '' });
const SEARCH_MAX = 40; // characters in the Contacts search
const DRAWER_MS = 220; // the filter panel's slide: a little longer than its CSS animation
const FILTER_KEYS = Object.freeze({ language: 'contactLanguage', state: 'contactState', period: 'contactPeriod' });
const START = WITH_SAMPLES ? addSampleData({ bills: BILLS, contacts: CONTACTS }) : { bills: BILLS, contacts: CONTACTS };
const SEED = Object.freeze({ today: TODAY, bills: START.bills, contacts: START.contacts, settings: Object.freeze({ upiId: '', borrowRatePercent: null }) });
// Why a call does not start, in one line (the reasons of mayCall in src/followups.js).
const REFUSALS = {
  paid: (c) => `Not calling ${c.name}: this bill is paid.`,
  disputed: (c) => `Not calling ${c.name}: this bill is disputed. Talk to ${c.name} yourself.`,
  do_not_call: (c) => `Not calling ${c.name}: ${c.name} asked not to be called again.`,
  paused: (c) => `Not calling ${c.name}: calls to ${c.name} are paused. Resume them on Bills.`,
};
const UPI_NOTES = {
  bad: 'That is not a UPI ID. Write it as name@bank, for example lakshmi.fabrics@okhdfcbank.',
  saved: 'Saved. The Pay now link in the WhatsApp bill pays this UPI ID.',
  removed: 'UPI ID removed. The WhatsApp bill shows no link.',
};
const RATE_NOTES = {
  bad: 'That is not a rate. Write a number above 0 and up to 100, for example 18.',
  saved: 'Saved. The ROI meter works out the interest saved at this rate.',
  removed: 'Rate removed. The ROI meter shows no interest figure.',
};
const INVOICE_NOTES = {
  bad: 'That is not an invoice number. Use up to 24 letters, digits, spaces or / . _ - and start with a letter or digit.',
  saved: 'Saved. The number is on the bill page, the WhatsApp bill and the complaint draft.',
  removed: 'Invoice number removed.',
};

const $stage = document.getElementById('stage');
const $owner = document.getElementById('owner-screen');
const $buyer = document.getElementById('buyer-screen');
const $buyerPhone = document.getElementById('buyer-phone');
const $ownerLabel = document.getElementById('owner-label');
const $buyerLabel = document.getElementById('buyer-label');
const $ownerSub = document.getElementById('owner-sub');
const $steps = document.getElementById('steps');
const STACKED = window.matchMedia('(max-width: 819px)'); // the two phones stack on a narrow screen
const $sound = document.getElementById('sound');
const $toast = document.getElementById('toast');
const $waNotice = document.getElementById('wa-notice');
const $tabs = document.querySelectorAll('[data-tab]');
const $dayNext = document.getElementById('day-next');
const $weekNext = document.getElementById('week-next');
const $demoReset = document.getElementById('demo-reset');
const $saveNote = document.getElementById('save-note');

// Where the demo starts, and where "Reset demo" brings it back to.
function startState() {
  return {
    tab: WITH_SAMPLES ? 'dashboard' : 'owner', // the demo opens on Dashboard; the checks' script mode on Owner chat
    billFilter: 'all',
    config: { stt: false, tts: false, llm: false },
    sound: true,
    busy: false,
    listening: null,
    today: SEED.today,
    contacts: SEED.contacts,
    bills: SEED.bills,
    settings: SEED.settings,
    upiNote: null,
    rateNote: null,
    invoiceNote: null,
    openBillPage: null,
    openContact: null,
    focusContact: null, // the buyer that Bills and Audit show after a jump from Contacts
    contactLanguage: 'all',
    contactState: 'all',
    contactPeriod: 'all',
    contactForm: null, // the Add contact sheet's fields while it is open
    importOpen: false,
    contactNote: null,
    contactSearch: '',
    filtersOpen: false,
    filtersSlide: false, // true only while the filter panel slides in
    openComplaint: null,
    chat: [{ who: 'bot', line: ownerLines.greeting() }],
    owner: initialOwnerState(),
    call: null,
    openBill: null,
    openAudit: null, // the Audit tab row that is open, as 'billId:callIndex'
    aiBrief: null, // GPT's words for the Dashboard brief, as { key, goodWord, headline }; in memory only, never saved
    auditOutcome: 'all', // the Audit tab's disposition filter
    auditPeriod: 'all', // the Audit tab's month filter
    ownerNote: [], // the owner's messages of the note in progress; a call the owner starts saves them
  };
}

let app = startState();
let demoRun = 0; // goes up on "Reset demo", so a reply, a recording or a voice line from before the reset is dropped
let drafts = { owner: '', buyer: '' }; // what is in each text box, put back after every render
connectVoice(() => ({ sound: app.sound, tts: app.config.tts, run: demoRun }));

// Every change to the bills, the contacts, the date or the setting is saved; a save that fails leaves a quiet note.
function update(patch) {
  const before = app;
  app = { ...app, ...patch };
  render();
  if (SAVED_FIELDS.some((key) => app[key] !== before[key])) showSaveNote(saveState(app, SEED));
  askBriefWords();
}

// With the OpenAI key, GPT words the Dashboard's good word and headline. Asked only while the Dashboard shows and
// only when its facts change, never from render(). A failure keeps the rules' words and shows no notice, because
// this is the first screen and the venue's network is shared.
let briefAsked = null; // the key of the facts last sent
function askBriefWords() {
  if (!app.config.llm || app.tab !== 'dashboard') return;
  const { facts } = ownerBrief(app, new Date().getHours());
  const key = briefKey(facts);
  if (key === briefAsked) return;
  briefAsked = key;
  postJson('/api/brief', facts)
    .then((words) => {
      if (typeof words?.goodWord !== 'string' || typeof words?.headline !== 'string') throw new Error('unreadable brief');
      update({ aiBrief: { key, goodWord: words.goodWord, headline: words.headline } });
    })
    .catch((err) => console.warn('Brief wording unavailable; the rules\' words stay.', err.message));
}

function showSaveNote(note) {
  $saveNote.textContent = note ?? '';
  $saveNote.hidden = !note;
}

// --- Small helpers --------------------------------------------------------------------------------

const contactById = (id) => app.contacts.find((c) => c.id === id);
const billById = (id) => app.bills.find((b) => b.id === id);
const elapsed = (call) => Math.round((performance.now() - call.startedAt) / 1000);

function callClock() {
  const time = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  return `${shortDate(app.today)}, ${time.toLowerCase()}`;
}

const longDate = (iso) => `${shortDate(iso)} ${iso.slice(0, 4)}`;

let toastTimer = null;
function notice(message) {
  $toast.textContent = message;
  $toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $toast.hidden = true; }, TOAST_MS);
}

// The notification the buyer's phone shows when KaasuPesu sends the bill on WhatsApp (simulated, like the bill).
// It sits outside the buyer's screen, which re-renders on every change, so it drops in once and leaves on its own.
let waNoticeTimer = null;
function notifyWhatsApp(bill, state) {
  $waNotice.innerHTML = `<div>
      <p class="wa-app">WhatsApp · now</p>
      <strong>${esc(OWNER.business)}</strong>
      <p class="wa-msg">Bill of ₹${rupees(bill.amount)} (${dayMonth(bill.billDate)}). Pay by ${dayMonth(state.promisedDate)} with the UPI link.</p>
    </div>
    <span class="avatar" aria-hidden="true">${esc(initials(OWNER.business))}</span>`;
  $waNotice.classList.add('show');
  clearTimeout(waNoticeTimer);
  waNoticeTimer = setTimeout(() => { $waNotice.classList.remove('show'); }, WA_NOTICE_MS);
}

// The AI path is optional: any failure here means "use the built-in rules".
async function tryPost(url, body) {
  try {
    return await postJson(url, body);
  } catch (err) {
    console.warn(err.message);
    notice('AI reading unavailable; used the built-in rules.');
    return null;
  }
}

// --- Listening ------------------------------------------------------------------------------------
// With a Wispr key: record, convert to 16 kHz WAV and send to /api/stt. Without: the browser's en-IN recognition.

const mic = { target: null, stopping: false, startedAt: 0, ready: Promise.resolve(), stream: null, recorder: null, chunks: [], recognition: null, transcript: '', score: null };

function resetMic() {
  Object.assign(mic, { target: null, stopping: false, stream: null, recorder: null, chunks: [], recognition: null, transcript: '', score: null });
  update({ listening: null });
}

function startListening(target) {
  if (mic.target || app.busy) return;
  // Chrome allows the microphone only on localhost or HTTPS; opened by IP, say why instead of failing silently.
  if (!window.isSecureContext) {
    notice(`The microphone works only on localhost or HTTPS: open http://localhost${location.port ? `:${location.port}` : ''}, or type.`);
    return;
  }
  Object.assign(mic, { target, startedAt: performance.now(), chunks: [], transcript: '', score: null });
  update({ listening: target });
  mic.ready = app.config.stt ? openRecorder() : openRecognition();
}

async function openRecorder() {
  const run = demoRun;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (run !== demoRun) {
      stream.getTracks().forEach((track) => track.stop()); // "Reset demo" came while the browser asked for the mic
      return;
    }
    mic.stream = stream;
    mic.recorder = new MediaRecorder(mic.stream);
    mic.recorder.ondataavailable = (event) => {
      if (event.data.size) mic.chunks = [...mic.chunks, event.data];
    };
    mic.recorder.start();
  } catch (err) {
    console.warn('Microphone unavailable:', err.message);
    notice('Microphone unavailable. Type instead.');
  }
}

async function openRecognition() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    notice('This browser has no speech recognition. Type instead.');
    return;
  }
  const recognition = new Recognition();
  recognition.lang = 'en-IN';
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.onresult = (event) => {
    const results = Array.from(event.results);
    mic.transcript = results.map((result) => result[0].transcript).join(' ');
    mic.score = speechScore(results.map((result) => result[0].confidence)); // kept for the Audit tab
  };
  recognition.onerror = (event) => console.warn('Speech recognition error:', event.error);
  recognition.start();
  mic.recognition = recognition;
}

function stopRecorder() {
  return new Promise((resolve) => {
    const { recorder } = mic;
    recorder.onstop = () => {
      mic.stream?.getTracks().forEach((track) => track.stop());
      resolve(new Blob(mic.chunks, { type: recorder.mimeType || 'audio/webm' }));
    };
    recorder.stop();
  });
}

// Wispr takes 16 kHz mono PCM16 WAV: decode the recording, render it to one 16 kHz channel, then encode it.
async function toWav(blob) {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * WAV_RATE)), WAV_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const rendered = await offline.startRendering();
    return new Blob([encodeWav(rendered.getChannelData(0), WAV_RATE)], { type: 'audio/wav' });
  } finally {
    context.close();
  }
}

// Wispr is told which languages to expect from this speaker and the question KaasuPesu just asked.
function sttUrl(target) {
  // The owner speaks the note and a new contact; the buyer speaks the call's language.
  const lang = target === 'buyer' ? app.call?.state.language ?? 'en' : 'owner';
  const asked = target === 'contact' ? 'Name, business, city, language and phone of a new buyer' : lastQuestion(target);
  return `/api/stt?${new URLSearchParams({ lang, asked })}`;
}

function lastQuestion(target) {
  const lines = target === 'owner'
    ? app.chat.filter((item) => item.who === 'bot').map((item) => item.line)
    : (app.call?.turns ?? []).filter((turn) => turn.who === 'agent').map((turn) => turn.line);
  return lines.at(-1)?.text.slice(0, ASKED_MAX_CHARS) ?? '';
}

function stopRecognition() {
  return new Promise((resolve) => {
    const { recognition } = mic;
    const timer = setTimeout(resolve, 1500);
    recognition.onend = () => {
      clearTimeout(timer);
      resolve();
    };
    recognition.stop();
  });
}

async function stopListening() {
  const { target } = mic;
  if (!target || mic.stopping) return; // a second Stop tap or release must not run this twice
  mic.stopping = true;
  const run = demoRun;
  await mic.ready;
  if (run !== demoRun) return; // "Reset demo" dropped this recording
  const heldMs = performance.now() - mic.startedAt;
  let text = '';
  let audioUrl = null;
  let score = null; // only the browser's recognition gives a score; Wispr gives none
  if (mic.recorder) {
    const blob = await stopRecorder();
    if (heldMs >= MIN_RECORDING_MS && blob.size > 0) {
      audioUrl = URL.createObjectURL(blob);
      try {
        text = (await postAudio(sttUrl(target), await toWav(blob))).transcript ?? '';
      } catch (err) {
        console.warn(err.message);
        notice('Could not transcribe that. Type instead.');
      }
    }
  } else if (mic.recognition) {
    await stopRecognition();
    text = heldMs >= MIN_RECORDING_MS ? mic.transcript : '';
    score = text ? mic.score : null;
  }
  if (run !== demoRun) return;
  resetMic();
  if (target === 'contact') fillContact(text);
  else if (target === 'owner') await ownerSays(text, 'speech', audioUrl, score);
  else await buyerSays(text, 'speech', audioUrl, score);
}

// --- The owner's side -----------------------------------------------------------------------------

async function ownerSays(raw, source, audioUrl = null, score = null) {
  if (app.busy) return;
  const text = String(raw ?? '').trim();
  if (!text) {
    applyOwner({ kind: 'silence' });
    return;
  }
  const ownerNote = nextOwnerNote(app.ownerNote, app.owner.step, { text, source, score });
  update({ chat: [...app.chat, { who: 'owner', text, source, audioUrl }], ownerNote, busy: true });
  const run = demoRun;
  const extracted = app.config.llm && FREE_TEXT_STEPS.has(app.owner.step)
    ? await tryPost('/api/extract', { text, contacts: app.contacts.map((c) => ({ name: c.name, business: c.business })) })
    : null;
  if (run !== demoRun) return; // "Reset demo" came while GPT was reading
  update({ busy: false });
  applyOwner({ kind: 'utterance', text, source, extracted });
}

function applyOwner(input) {
  const { state, replies, events } = ownerStep(app.owner, input, { contacts: app.contacts, bills: app.bills, owner: OWNER, today: app.today });
  const created = events.filter((e) => e.type === 'contactCreated').map((e) => e.contact);
  const command = commandsFrom(events);
  const fresh = events.find((e) => e.type === 'billReady')?.bill ?? null;
  // Chasing the same bill again keeps its calls and promise; only the amount and call language update.
  const existing = fresh ? billById(fresh.id) : null;
  const ready = existing ? { ...existing, amount: fresh.amount, language: fresh.language } : fresh;
  update({
    owner: state,
    contacts: command.contacts([...app.contacts, ...created]),
    bills: command.bills(ready ? [...app.bills.filter((b) => b.id !== ready.id), ready] : app.bills),
    chat: [
      ...app.chat,
      ...created.map((c) => ({ who: 'note', text: `Saved ${c.name} (${c.phone}).` })),
      ...replies.map((line) => ({ who: 'bot', line })),
    ],
  });
  speakAll(replies);
  // The call screen opens at once; its lines queue behind "Seri, ... call pannren" instead of waiting on it.
  if (ready) beginCall(ready.id, null, app.ownerNote);
}

// The owner's commands in Owner chat: mark a bill paid, pause or resume KaasuPesu's calls to a buyer.
function commandsFrom(events) {
  const paid = new Map(events.filter((e) => e.type === 'markPaid').map((e) => [e.billId, e.paidDate ?? app.today]));
  const pause = new Map(events.filter((e) => e.type === 'pauseCalls' || e.type === 'resumeCalls').map((e) => [e.contactId, e.type === 'pauseCalls']));
  return {
    bills: (bills) => bills.map((b) => (paid.has(b.id) ? markPaid(b, paid.get(b.id), 'owner') : b)),
    contacts: (contacts) => contacts.map((c) => (pause.has(c.id) ? setPaused(c, pause.get(c.id)) : c)),
  };
}

// --- The call -------------------------------------------------------------------------------------

// Every call starts here, the owner's and the automatic ones, and goes through mayCall first.
// auto: null for the owner's call, or { reason } for an automatic follow-up. ownerNote: what the owner said to start it.
function beginCall(billId, auto = null, ownerNote = []) {
  if (app.call && !app.call.state.ended) {
    notice('Finish the current call first.');
    return;
  }
  const bill = billById(billId);
  const contact = contactById(bill.contactId);
  const verdict = mayCall(contact, bill);
  if (!verdict.ok) {
    const text = REFUSALS[verdict.reason](contact);
    notice(text);
    update({ chat: [...app.chat, { who: 'note', text }] });
    return;
  }
  const { state, replies } = startCall({ bill, contact, owner: OWNER, today: app.today });
  const call = {
    billId, contactId: contact.id, state, startedAt: performance.now(), callTime: callClock(),
    turns: replies.map((line) => ({ who: 'agent', line, at: 0 })), summary: null, callIndex: null,
    date: app.today, auto: Boolean(auto), autoReason: auto?.reason ?? null, ownerNote,
  };
  drafts = { ...drafts, buyer: '' }; // a new call starts with an empty reply box
  clearTimeout(waNoticeTimer);
  $waNotice.classList.remove('show'); // a notification from an earlier call does not cover this one
  const calling = `${auto ? 'Automatic follow-up: calling' : 'Calling'} ${contact.name} (${contact.business})…`;
  update({ call, chat: [...app.chat, { who: 'note', text: calling }] });
  moveCursor('buyer');
  if (STACKED.matches) $buyerPhone.scrollIntoView({ block: 'start' });
  speakAll(replies);
}

// Wispr Flow types where the cursor is, so when the conversation moves to the other phone, the cursor goes with it.
function moveCursor(form) {
  if (!document.activeElement?.closest?.('form[data-form]')) return;
  document.querySelector(`form[data-form="${form}"] input`)?.focus();
}

async function buyerSays(raw, source, audioUrl = null, score = null) {
  const { call } = app;
  if (!call || call.state.ended || app.busy) return;
  const at = elapsed(call);
  const text = String(raw ?? '').trim();
  if (!text) {
    applyCall({ kind: 'silence', at });
    return;
  }
  const asked = [...call.turns].reverse().find((turn) => turn.who === 'agent')?.line.gloss ?? '';
  update({ call: { ...call, turns: [...call.turns, { who: 'buyer', text, at, audioUrl, source, score }] }, busy: true });
  const run = demoRun;
  const classified = app.config.llm && call.state.phase === 'awaitDate' ? await tryPost('/api/classify', { text, asked }) : null;
  if (run !== demoRun) return; // "Reset demo" came while GPT was reading
  update({ busy: false });
  applyCall({ kind: 'reply', text, at, classified });
}

function applyCall(input) {
  const { call } = app;
  const ctx = { bill: billById(call.billId), contact: contactById(call.contactId), owner: OWNER, today: app.today };
  const { state, replies } = callStep(call.state, input, ctx);
  const at = elapsed(call);
  const silent = input.kind === 'silence' ? [{ who: 'buyer', text: '(no answer)', at: input.at, silent: true }] : [];
  const next = { ...call, state, turns: [...call.turns, ...silent, ...replies.map((line) => ({ who: 'agent', line, at }))] };
  if (state.billSent && !call.state.billSent) notifyWhatsApp(ctx.bill, state);
  if (!state.ended) {
    update({ call: next });
    speakAll(replies);
    return;
  }
  finishCall(next, ctx, replies);
}

function finishCall(call, ctx, replies) {
  const summary = summarizeCall(call.state, ctx);
  const record = {
    time: call.callTime, turns: call.turns, summary,
    date: call.date, outcome: call.state.outcome ?? 'unclear', promisedDate: call.state.promisedDate ?? null, auto: call.auto,
    ownerNote: call.ownerNote,
  };
  const bills = app.bills.map((b) => (b.id === call.billId ? applyCallOutcome(b, call.state, record) : b));
  const callIndex = bills.find((b) => b.id === call.billId).calls.length - 1;
  const contacts = app.contacts.map((c) => (c.id === call.contactId ? applyContactOutcome(c, call.state.outcome) : c));
  update({
    call: { ...call, summary, callIndex },
    bills,
    contacts,
    chat: [...app.chat, { who: 'summary', billId: call.billId, callIndex }, { who: 'bot', line: summary.voiceNote }],
  });
  moveCursor('owner');
  const run = demoRun;
  // The next automatic follow-up, if a date move queued one, rings once the owner has heard this call's voice note.
  speakAll(replies)
    .then(() => (run === demoRun ? speakAll([summary.voiceNote]) : undefined))
    .then(() => (run === demoRun ? nextFollowUp() : undefined));
}

// --- Automatic follow-ups (Round 3, plan item 2) ---------------------------------------------------
// Moving the date queues the calls due that day; they start one at a time, each once the call before it has ended.
// Nothing queues them on load, on a reload or after a reset, so the scripted demo never meets one.
let followUpQueue = [];

function queueFollowUps() {
  followUpQueue = dueFollowUps(app.bills, app.contacts, app.today).map(({ bill }) => bill.id);
  nextFollowUp();
}

function nextFollowUp() {
  if (app.busy || (app.call && !app.call.state.ended)) return;
  while (followUpQueue.length) {
    const [billId, ...rest] = followUpQueue;
    followUpQueue = rest;
    const bill = billById(billId);
    const contact = bill ? contactById(bill.contactId) : null;
    // Still due? Since the date moved, the owner may have marked it paid, paused the buyer or called already.
    const due = contact ? followUpDue(bill, contact, app.today) : null;
    if (due) {
      beginCall(billId, due);
      return;
    }
  }
}

function turnsFor(scope, billId, callIndex) {
  if (scope === 'live') return app.call?.turns ?? [];
  return billById(billId)?.calls[Number(callIndex)]?.turns ?? [];
}

function playMoment(billId, callIndex) {
  const record = billById(billId)?.calls[callIndex];
  if (!record?.summary.keyMoment) return;
  const { at } = record.summary.keyMoment;
  const index = record.turns.findIndex((turn) => turn.who === 'buyer' && turn.at >= at);
  playTurns(record.turns, Math.max(0, index));
}

// --- Rendering ------------------------------------------------------------------------------------

function render() {
  const focusedForm = document.activeElement?.closest?.('form')?.dataset.form;
  const active = document.activeElement;
  const searchCaret = active?.id === 'contact-search' ? { start: active.selectionStart, end: active.selectionEnd } : null; // the Contacts search keeps its cursor
  const caret = caretIn(document.activeElement);
  drafts = readDrafts();
  const billsScroll = $owner.querySelector('.list')?.scrollTop ?? 0; // a button on Bills keeps the list where it was
  // The demo's date, on the laptop and on the phone: the day KaasuPesu works from. The AI status is on Settings.
  document.querySelectorAll('[data-demo-date]').forEach((day) => { day.textContent = longDate(app.today); });
  $tabs.forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.tab === app.tab)));
  $sound.textContent = app.sound ? 'Sound on' : 'Sound off';
  $sound.setAttribute('aria-pressed', String(app.sound));
  $ownerLabel.textContent = `Owner · ${OWNER.business}, ${OWNER.city}`;
  $ownerSub.textContent = `${OWNER.business} · owner`;
  document.querySelectorAll('[data-clock]').forEach((clock) => { clock.textContent = clockNow(); });
  $steps.innerHTML = renderSteps(app);
  $buyerLabel.textContent = buyerLabel(app);
  const views = { dashboard: renderDashboard, bills: renderBills, contacts: renderContacts, audit: renderAudit, settings: renderSettings };
  $owner.innerHTML = (views[app.tab] ?? renderOwner)(app);
  $buyer.innerHTML = renderBuyer(app);
  document.querySelectorAll('.chat, .call-scroll').forEach((list) => { list.scrollTop = list.scrollHeight; });
  const bills = $owner.querySelector('.list');
  if (bills) bills.scrollTop = billsScroll;
  restoreBoxes(focusedForm, caret);
  if (searchCaret) restoreSearch(searchCaret);
}

// render() rebuilds both phones, which would empty their text boxes. What is typed there is read first and put back
// after, with the caret where it was. A box that is not on screen (Bills, or no call) keeps its text for later.
const boxOf = (form) => document.querySelector(`form[data-form="${form}"] input`);
const caretIn = (el) => (el?.matches?.('form[data-form] input') ? { start: el.selectionStart, end: el.selectionEnd } : null);

function readDrafts() {
  return { owner: boxOf('owner')?.value ?? drafts.owner, buyer: boxOf('buyer')?.value ?? drafts.buyer };
}

function restoreBoxes(focusedForm, caret) {
  for (const [form, text] of Object.entries(drafts)) {
    const box = boxOf(form);
    if (box) box.value = text;
  }
  const focused = focusedForm ? boxOf(focusedForm) : null;
  if (!focused) return;
  focused.focus();
  if (caret) focused.setSelectionRange(caret.start, caret.end);
}

// After a render, the Contacts search gets back the focus and the cursor it had.
function restoreSearch(caret) {
  const box = document.getElementById('contact-search');
  if (!box) return;
  box.focus();
  box.setSelectionRange(caret.start, caret.end);
}

// The Add contact sheet: a spoken or typed line fills the fields, and the owner checks them before Save.
function fillContact(text) {
  const heard = String(text ?? '').trim();
  if (!heard) {
    update({ contactNote: 'Nothing heard. Say or type the contact again.' });
    return;
  }
  update({ contactForm: { ...parseContactLine(heard), heard }, contactNote: null });
}

function saveContact(form) {
  const fields = Object.fromEntries(['name', 'business', 'city', 'language', 'phone'].map((key) => [key, form.elements[key]?.value ?? '']));
  const result = newContact(fields, app.contacts);
  if (!result.ok) {
    update({ contactForm: { ...fields, heard: app.contactForm?.heard ?? '' }, contactNote: result.reason });
    return;
  }
  update({ contacts: [...app.contacts, result.contact], contactForm: null, contactNote: `${result.contact.name} added.` });
}

// --- Events ---------------------------------------------------------------------------------------

$stage.addEventListener('click', (event) => {
  const el = event.target.closest('[data-action]');
  if (!el) return;
  const { action, value, bill, call, turn, scope, contact } = el.dataset;
  const handlers = {
    'owner-say': () => ownerSays(value, 'text'),
    'owner-silence': () => applyOwner({ kind: 'silence' }),
    'buyer-say': () => buyerSays(value, 'text'),
    'buyer-silence': () => buyerSays('', 'speech'),
    'buyer-mic': () => (mic.target === 'buyer' ? stopListening() : startListening('buyer')),
    'call-bill': () => beginCall(bill),
    'toggle-bill': () => update({ openBill: app.openBill === bill ? null : bill }),
    'toggle-audit': () => update({ openAudit: app.openAudit === `${bill}:${call}` ? null : `${bill}:${call}` }),
    'play-from': () => playTurns(turnsFor(scope, bill, call), Number(turn)),
    'play-moment': () => playMoment(bill, Number(call)),
    'mark-paid': () => update({ bills: app.bills.map((b) => (b.id === bill ? markPaid(b, app.today, 'owner') : b)) }),
    'pause-calls': () => update({ contacts: app.contacts.map((c) => (c.id === contact ? setPaused(c, true) : c)) }),
    'resume-calls': () => update({ contacts: app.contacts.map((c) => (c.id === contact ? setPaused(c, false) : c)) }),
    'toggle-complaint': () => update({ openComplaint: app.openComplaint === bill ? null : bill }),
    'toggle-billpage': () => update({ openBillPage: app.openBillPage === bill ? null : bill, invoiceNote: null }),
    'bill-filter': () => update({ billFilter: BILL_FILTERS.includes(value) ? value : 'all' }),
    'audit-outcome': () => update({ auditOutcome: OUTCOME_IDS.includes(value) ? value : 'all' }),
    'audit-period': () => update({ auditPeriod: PERIOD_IDS.includes(value) ? value : 'all' }),
    'toggle-contact': () => update({ openContact: app.openContact === contact ? null : contact }),
    'jump': () => update({
      tab: JUMP_TABS.includes(value) ? value : 'bills', focusContact: contact, openContact: null,
      billFilter: 'all', auditOutcome: 'all', auditPeriod: 'all',
    }),
    'clear-focus': () => update({ focusContact: null }),
    'contact-language': () => update({ contactLanguage: CONTACT_LANGUAGES.some((o) => o.id === value) ? value : 'all' }),
    'contact-state': () => update({ contactState: CONTACT_STATES.some((o) => o.id === value) ? value : 'all' }),
    'contact-period': () => update({ contactPeriod: PERIOD_IDS.includes(value) ? value : 'all' }),
    'add-contact': () => update({ tab: 'contacts', contactForm: EMPTY_FORM, importOpen: false, openContact: null, contactNote: null }),
    'close-contact-form': () => update({ contactForm: null }),
    'contact-fill': () => fillContact(document.getElementById('contact-say')?.value ?? ''),
    'contact-mic': () => (mic.target === 'contact' ? stopListening() : startListening('contact')),
    'open-import': () => update({ importOpen: true, contactForm: null, openContact: null, contactNote: null }),
    'close-import': () => update({ importOpen: false }),
    'import-contacts': () => {
      const result = importContacts(app.contacts);
      update({ contacts: result.contacts, importOpen: false, contactNote: `${result.added} contacts imported from the sample file.` });
    },
    'dash-group': () => update({ tab: 'bills', billFilter: BILL_FILTERS.includes(value) ? value : 'all', focusContact: null }),
    'open-filters': () => {
      update({ filtersOpen: true, filtersSlide: true, openContact: null, contactForm: null, importOpen: false });
      setTimeout(() => update({ filtersSlide: false }), DRAWER_MS); // the slide plays once, not on each tap inside
    },
    'close-filters': () => update({ filtersOpen: false }),
    'clear-filters': () => update({ contactLanguage: 'all', contactState: 'all', contactPeriod: 'all' }),
    'clear-filter': () => {
      if (FILTER_KEYS[value]) update({ [FILTER_KEYS[value]]: 'all' });
    },
    'approve-complaint': () => update({ bills: app.bills.map((b) => (b.id === bill ? { ...b, complaint: { approvedOn: app.today } } : b)) }),
  };
  handlers[action]?.();
});

// Text a dictation app put in the box counts as heard, so a heard amount still gets the sound-alike question, and it
// is sent once it has settled, as a recording is. Typed text still waits for Enter.
const dictation = { form: null, timer: null };
const isDictated = (event) => DICTATED_INPUTS.has(event.inputType)
  || (event.inputType === 'insertText' && (event.data?.length ?? 0) > 1);

// The Contacts search filters the list as the owner types; the render keeps the cursor in the box.
$stage.addEventListener('input', (event) => {
  if (event.target.id === 'contact-search') update({ contactSearch: event.target.value.slice(0, SEARCH_MAX) });
});

$stage.addEventListener('input', (event) => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  clearTimeout(dictation.timer);
  if (!isDictated(event)) return; // typing after dictation keeps it marked as heard; Enter sends it
  dictation.form = form.dataset.form;
  dictation.timer = setTimeout(sendDictation, DICTATION_SEND_MS);
});

function sendDictation() {
  if (app.busy) {
    dictation.timer = setTimeout(sendDictation, DICTATION_SEND_MS);
    return;
  }
  document.querySelector(`form[data-form="${dictation.form}"]`)?.requestSubmit();
}

$stage.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  if (form.matches('[data-contact-form]')) {
    saveContact(form);
    return;
  }
  if (form.matches('[data-upi]')) {
    saveUpi(form.elements.upi.value);
    return;
  }
  if (form.matches('[data-rate]')) {
    saveRate(form.elements.rate.value);
    return;
  }
  if (form.matches('[data-invoice]')) {
    saveInvoice(form.dataset.bill, form.elements.invoice.value);
    return;
  }
  const input = form.elements.text;
  const text = input.value.trim();
  const source = dictation.form === form.dataset.form ? 'speech' : 'text';
  clearTimeout(dictation.timer);
  dictation.form = null;
  if (!text) return; // an empty typed message is not a failed recording
  input.value = '';
  if (form.dataset.form === 'owner') ownerSays(text, source);
  else buyerSays(text, source);
});

// The owner's UPI ID: kept only when it reads as one; an empty box removes it. A refused ID stays in the box to fix.
function saveUpi(raw) {
  const upiId = String(raw ?? '').trim();
  if (upiId && !isUpiId(upiId)) {
    update({ upiNote: { ok: false, text: UPI_NOTES.bad, typed: upiId } });
    return;
  }
  update({ settings: { ...app.settings, upiId }, upiNote: { ok: true, text: upiId ? UPI_NOTES.saved : UPI_NOTES.removed } });
}

// The owner's own yearly borrowing rate, for the ROI meter: kept only when it reads as a rate; an empty box removes it.
function saveRate(raw) {
  const typed = String(raw ?? '').trim();
  const parsed = parseRatePercent(typed);
  if (!parsed.ok) {
    update({ rateNote: { ok: false, text: RATE_NOTES.bad, typed } });
    return;
  }
  update({ settings: { ...app.settings, borrowRatePercent: parsed.value }, rateNote: { ok: true, text: parsed.value === null ? RATE_NOTES.removed : RATE_NOTES.saved } });
}

// A bill's optional invoice number: kept only when it reads as one; an empty box removes it.
function saveInvoice(billId, raw) {
  const typed = String(raw ?? '').trim();
  const parsed = parseInvoiceNo(typed);
  if (!parsed.ok) {
    update({ invoiceNote: { billId, ok: false, text: INVOICE_NOTES.bad, typed } });
    return;
  }
  update({
    bills: app.bills.map((b) => (b.id === billId ? setInvoiceNo(b, parsed.value) : b)),
    invoiceNote: { billId, ok: true, text: parsed.value === null ? INVOICE_NOTES.removed : INVOICE_NOTES.saved },
  });
}

// Hold to talk: pointer or keyboard (Space / Enter) on the owner's mic button.
$stage.addEventListener('pointerdown', (event) => {
  const el = event.target.closest('[data-hold]');
  if (!el) return;
  event.preventDefault();
  startListening(el.dataset.hold);
});
$stage.addEventListener('keydown', (event) => {
  const el = event.target.closest?.('[data-hold]');
  if (el && (event.key === ' ' || event.key === 'Enter') && !event.repeat) {
    event.preventDefault();
    startListening(el.dataset.hold);
  }
});
const releaseHold = () => {
  if (mic.target === 'owner') stopListening();
};
document.addEventListener('pointerup', releaseHold);
document.addEventListener('pointercancel', releaseHold);
document.addEventListener('keyup', (event) => {
  if (event.key === ' ' || event.key === 'Enter') releaseHold();
});

$tabs.forEach((tab) => tab.addEventListener('click', () => update({ tab: tab.dataset.tab })));
$sound.addEventListener('click', () => {
  if (app.sound && 'speechSynthesis' in window) speechSynthesis.cancel();
  update({ sound: !app.sound });
});

// The demo's date moves only between calls, so a call never changes its date half-way. Moving it changes what Bills
// shows (a passed promise reads Missed, an old bill Past 45 days) and starts the follow-ups due that day.
function moveDate(days) {
  if (app.call && !app.call.state.ended) {
    notice('Finish the current call first.');
    return;
  }
  if (app.busy) return;
  update({ today: addDays(app.today, days) });
  queueFollowUps();
}

// "Reset demo" while a microphone is live: stop it and send nothing.
function dropMic() {
  if (!mic.target) return;
  mic.recognition?.abort();
  if (mic.recorder?.state === 'recording') mic.recorder.stop();
  mic.stream?.getTracks().forEach((track) => track.stop());
  Object.assign(mic, { target: null, stopping: false, stream: null, recorder: null, chunks: [], recognition: null, transcript: '', score: null });
}

// Back to the start without a reload, so the voices already fetched stay in memory. The keys found at load, the
// sound setting and the theme stay as they are.
function resetDemo() {
  demoRun += 1;
  dropMic();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  clearTimeout(dictation.timer);
  dictation.form = null;
  clearTimeout(waNoticeTimer);
  $waNotice.classList.remove('show');
  clearTimeout(toastTimer);
  $toast.hidden = true;
  drafts = { owner: '', buyer: '' };
  for (const box of document.querySelectorAll('form[data-form] input')) box.value = '';
  followUpQueue = [];
  update({ ...startState(), config: app.config, sound: app.sound, aiBrief: app.aiBrief }); // GPT's words show only for their own facts
  clearSaved(); // after the update, which saved the start: a reload now starts from the seed as well
  showSaveNote(null);
}

$dayNext.addEventListener('click', () => moveDate(1));
$weekNext.addEventListener('click', () => moveDate(WEEK_DAYS));
$demoReset.addEventListener('click', resetDemo);

initLayout();
initTheme();
initNav();
initStory();

// Saved data comes back before the first render; nothing is called on load, even when a follow-up is due.
async function init() {
  const { data, note } = loadSaved(SEED);
  app = { ...app, today: data.today, bills: data.bills, contacts: data.contacts, settings: data.settings };
  showSaveNote(note);
  try {
    const response = await fetch('/api/config');
    if (response.ok) app = { ...app, config: await response.json() };
    // The first ElevenLabs request of a session is slow; asking for the greeting now warms the voice up before the demo.
    if (app.config.tts) ttsUrl(app.chat[0].line.speak).catch((err) => console.warn('Voice warm-up failed:', err.message));
  } catch (err) {
    console.warn('Config unavailable; running the demo path.', err.message);
  }
  if ('speechSynthesis' in window) speechSynthesis.getVoices();
  render();
  askBriefWords();
}

init();
