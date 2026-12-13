// The buyer's phone: a lock screen until KaasuPesu rings, then the call, the buyer's replies and the WhatsApp bill
// the buyer receives. State in, HTML out.
import { OWNER, SAMPLE_REPLIES, SAMPLE_STOP_REPLIES, SAMPLE_YES_NO, rupees, dayMonth } from '/src/lines.js';
import { upiLink } from '/src/upi.js';
import { esc, chip, clockNow, initials, contactOf, billOf, renderTurn } from '/ui/parts.js';
import { flowHint } from '/ui/owner-view.js';

const SILENCE_SECONDS = 8; // what the "stay silent" button stands for
// While KaasuPesu asks for a date, the buyer can also ask not to be called again (the eighth reply type).
const DATE_SAMPLES = Object.fromEntries(Object.keys(SAMPLE_REPLIES).map((lang) => [lang, [...SAMPLE_REPLIES[lang], ...SAMPLE_STOP_REPLIES[lang]]]));
const SAMPLES_BY_PHASE = { awaitDate: DATE_SAMPLES, awaitBillOffer: SAMPLE_YES_NO };
const LANGUAGE_LABEL = { hi: 'Hindi', ta: 'Tamil', en: 'English' };
const UPI_LIMIT = 100000; // NPCI's limit for one ordinary UPI payment, in rupees
// Why KaasuPesu called again by itself, as the tag on the buyer's phone says it (the reasons of src/followups.js).
const FOLLOW_UP_REASONS = {
  missed_promise: (bill) => `the promise of ${dayMonth(bill.promisedDate)} was missed`,
  callback: () => 'the buyer asked for a call back',
  no_date: () => 'no date was given on the last call',
  legal_limit: () => 'the bill is past the 45-day limit',
};
const lockDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

export function buyerLabel(app) {
  const contact = app.call ? contactOf(app, app.call.contactId) : null;
  return contact ? `Buyer · ${contact.name}, ${contact.business}` : 'Buyer\'s phone';
}

export function renderBuyer(app) {
  const { call } = app;
  if (!call) {
    return `<div class="lock">
      <p class="lock-time">${esc(clockNow())}</p>
      <p class="lock-date">${esc(lockDate(app.today))}</p>
      <p class="lock-note"><strong>No call yet.</strong> KaasuPesu rings the buyer here when the owner confirms a bill in Owner chat, or presses Call on Bills.</p>
    </div>`;
  }
  const contact = contactOf(app, call.contactId);
  const bill = billOf(app, call.billId);
  const { language } = call.state;
  return `
    <header class="caller">
      <span class="avatar" aria-hidden="true">${esc(initials(OWNER.business))}</span>
      <strong>${esc(OWNER.business)}</strong>
      <span class="small">${call.state.ended ? 'Call ended' : '<span class="live-dot"></span>On call'} · KaasuPesu assistant · ${esc(LANGUAGE_LABEL[language])}</span>
      ${call.auto ? renderAutoTag(call, bill) : ''}
    </header>
    <div class="call-scroll">
      <p class="muted small">Simulated call to ${esc(contact.name)}, ${esc(contact.business)}, at ${esc(call.callTime)}. You are ${esc(contact.name)}: reply by voice or type.</p>
      <ol class="turns">${call.turns.map((turn, i) => renderTurn(turn, i, 'live')).join('')}</ol>
      ${call.state.billSent ? renderWhatsAppBill(app, bill, contact, call.state) : ''}
      ${call.state.ended ? '<p class="note">Call ended. The summary is in Owner chat.</p>' : ''}
    </div>
    ${call.state.ended ? '' : renderCallControls(app, call, language)}`;
}

function renderCallControls(app, call, language) {
  const samples = SAMPLES_BY_PHASE[call.state.phase]?.[language] ?? [];
  const listening = app.listening === 'buyer';
  return `
    <div class="chips" aria-label="Sample replies">
      ${samples.map((sample) => chip('buyer-say', sample, sample)).join('')}
      ${chip('buyer-silence', '', `Stay silent (${SILENCE_SECONDS} s)`)}
    </div>
    <form class="composer" data-form="buyer">
      ${flowHint(app)}
      <input name="text" autocomplete="off" aria-label="Type the buyer's reply" placeholder="Reply as the buyer">
      <button type="submit"${app.busy ? ' disabled' : ''}>Send</button>
      <button type="button" class="mic${listening ? ' live' : ''}" data-action="buyer-mic">${listening ? 'Stop' : 'No Wispr Flow? Tap to talk'}</button>
    </form>`;
}

function renderAutoTag(call, bill) {
  const why = FOLLOW_UP_REASONS[call.autoReason]?.(bill);
  return `<p class="auto-tag"><strong>Automatic follow-up</strong>${why ? ` · ${esc(why)}` : ''}</p>`;
}

// With the owner's UPI ID set, "Pay now (UPI)" is a real upi://pay link for this bill; without it, a disabled button.
function renderWhatsAppBill(app, bill, contact, state) {
  return `<article class="card wa" aria-label="Simulated WhatsApp bill">
    <p class="muted small">Simulated WhatsApp message to ${esc(contact.name)}. Nothing is sent.</p>
    <strong>${esc(OWNER.business)} · Bill</strong>
    <p><span class="amt">₹${rupees(bill.amount)}</span> · billed ${dayMonth(bill.billDate)} · promised ${dayMonth(state.promisedDate)}</p>
    ${bill.invoiceNo ? `<p class="muted small">Invoice ${esc(bill.invoiceNo)}</p>` : ''}
    ${app.settings?.upiId ? renderPayLink(app.settings.upiId, bill) : '<button type="button" disabled title="Simulated in the prototype">Pay now (UPI)</button>'}
  </article>`;
}

function renderPayLink(upiId, bill) {
  const href = upiLink({ upiId, payee: OWNER.business, amount: bill.amount, note: `Bill of ${dayMonth(bill.billDate)}`, ref: bill.id });
  const limit = bill.amount > UPI_LIMIT ? '<p class="muted small">One UPI payment is limited to ₹1,00,000.</p>' : '';
  return `<a class="pay" href="${esc(href)}">Pay now (UPI)</a>${limit}`;
}
