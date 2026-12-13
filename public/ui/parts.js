// Small pieces both phones use: escaping, chips, a transcript line and the call summary card. State in, HTML out:
// nothing here reads the page or changes anything.
import { INTENT_LABELS } from '/src/lines.js';
import { formatOffset } from '/src/flows.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
export const contactOf = (app, id) => app.contacts.find((c) => c.id === id);
export const billOf = (app, id) => app.bills.find((b) => b.id === id);
export const glossOf = (line) => (line.gloss && line.gloss !== line.text ? `<span class="gloss">${esc(line.gloss)}</span>` : '');
export const chip = (action, value, label) => `<button type="button" class="chip" data-action="${action}" data-value="${esc(value)}">${esc(label)}</button>`;
export const clockNow = () => new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?[ap]m$/i, '');
export const initials = (name) => name.split(/\s+/).map((word) => word[0]).join('').slice(0, 2).toUpperCase();

// A CRM filter pill: the buyer whose bills or calls are on show after a jump from Contacts. × shows every buyer again.
export function renderFocus(app) {
  const contact = app.focusContact ? contactOf(app, app.focusContact) : null;
  return contact ? `<div class="focus-pill" role="status">Showing ${esc(contact.name)}<button type="button" data-action="clear-focus" aria-label="Show every buyer">×</button></div>` : '';
}

export function renderSummary(app, bill, record, index) {
  const s = record.summary;
  const contact = contactOf(app, bill.contactId);
  const moment = s.keyMoment
    ? `<button type="button" class="link" data-action="play-moment" data-bill="${esc(bill.id)}" data-call="${index}">${esc(s.keyMoment.label)} at ${formatOffset(s.keyMoment.at)}</button>`
    : '';
  return `<article class="card summary" aria-label="Call summary">
    <header><strong>${esc(contact.name)} · call summary</strong><span class="muted small">${esc(record.time)}</span></header>
    <dl>
      <dt>Intent</dt><dd>${esc(INTENT_LABELS[s.intent])}</dd>
      <dt>${s.intent === 'promised' ? 'Promised' : 'Details'}</dt><dd>${esc(s.detail || 'None')}</dd>
      <dt>Tone</dt><dd>${esc(s.tone)}</dd>
      <dt>Next step</dt><dd>${esc(s.nextStep)}</dd>
    </dl>
    ${moment}
  </article>`;
}

export function renderTurn(turn, index, scope, billId = '', callIndex = '') {
  const who = turn.who === 'agent' ? 'KaasuPesu' : 'Buyer';
  const body = turn.line ? `${esc(turn.line.text)}${glossOf(turn.line)}` : esc(turn.text);
  return `<li class="turn ${turn.who}">
    <button type="button" class="time" data-action="play-from" data-scope="${scope}" data-bill="${esc(billId)}" data-call="${esc(callIndex)}" data-turn="${index}" aria-label="Play from ${formatOffset(turn.at)}">▶ ${formatOffset(turn.at)}</button>
    <div><span class="who">${who}</span>${body}</div>
  </li>`;
}
