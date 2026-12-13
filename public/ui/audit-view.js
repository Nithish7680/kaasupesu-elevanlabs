// The owner's phone, Audit tab: one iOS card per call with its confidence level. Two rows of filter buttons pick the
// calls by disposition and by month. "Transcript and data" opens a sheet with the reasons, the owner's note, the
// whole transcript and every saved field. State in, HTML out (the rows are src/audit.js, the filters
// src/audit-filters.js).
import { auditCalls, auditTotals } from '/src/audit.js';
import { PERIODS, outcomeOptions, filterAuditRows } from '/src/audit-filters.js';
import { formatOffset } from '/src/flows.js';
import { esc, glossOf, renderFocus } from '/ui/parts.js';
import { icon } from '/ui/bills-view.js';

const LEVEL_LABELS = { high: 'High', medium: 'Medium', low: 'Low' };
const keyOf = (row) => `${row.billId}:${row.callIndex}`;

export function renderAudit(app) {
  const bills = app.focusContact ? app.bills.filter((bill) => bill.contactId === app.focusContact) : app.bills; // after a jump from Contacts
  const all = auditCalls({ bills, contacts: app.contacts });
  if (!all.length) {
    return `<div class="list audit">${renderFocus(app)}<p class="muted small">No calls yet. Each call KaasuPesu makes is listed here, with how sure it can be of what it captured.</p></div>`;
  }
  const filters = { outcome: app.auditOutcome ?? 'all', period: app.auditPeriod ?? 'all' };
  const rows = filterAuditRows(all, filters, app.today);
  const t = auditTotals(rows);
  const open = all.find((row) => keyOf(row) === app.openAudit);
  return `<div class="list audit">
    ${renderFocus(app)}${renderFilters(all, filters, app.today)}
    <p class="muted small">${t.calls} ${t.calls === 1 ? 'call' : 'calls'} · High ${t.high} · Medium ${t.medium} · Low ${t.low}.
      Rules set the level: low for no clear answer, medium when KaasuPesu asked again or a needed detail is empty.
      Fixed lines write the summary. No model writes it.</p>
    ${rows.map(renderRow).join('') || '<p class="empty">No calls match these filters.</p>'}
  </div>${open ? renderSheet(open) : ''}`;
}

// Two rows of iOS-style buttons, as on Bills: the disposition of the call, then the month. Each shows its count.
function renderFilters(rows, filters, today) {
  const chip = (action, id, label, count, pressed) => `<button type="button" class="chip" data-action="${action}" data-value="${esc(id)}" aria-pressed="${pressed}">${esc(label)}<span>${count}</span></button>`;
  const outcomes = outcomeOptions(rows).map((o) => chip('audit-outcome', o.id, o.label, o.count, o.id === filters.outcome)).join('');
  const periods = PERIODS.map((p) => chip('audit-period', p.id, p.label, filterAuditRows(rows, { period: p.id }, today).length, p.id === filters.period)).join('');
  return `<div class="filters" role="group" aria-label="Disposition">${outcomes}</div>
    <div class="filters" role="group" aria-label="Date">${periods}</div>`;
}

function renderRow(row) {
  const meta = [row.time, row.language, row.auto ? 'automatic follow-up' : null,
    row.speechScore === null ? null : `lowest speech score ${row.speechScore.toFixed(2)}`].filter(Boolean);
  return `<article class="audit-row ios-card" data-audit="${esc(keyOf(row))}">
    <header><strong>${esc(row.buyer)}</strong><span class="level l-${esc(row.confidence.level)}">${esc(LEVEL_LABELS[row.confidence.level])}</span></header>
    <p class="small"><strong>${esc(row.outcomeLabel)}.</strong> ${esc(row.description)}</p>
    <p class="muted small mono">${meta.map(esc).join(' · ')}</p>
    <button type="button" class="audit-open" data-action="toggle-audit" data-bill="${esc(row.billId)}" data-call="${row.callIndex}">${icon('calls')}<span>Transcript and data</span></button>
  </article>`;
}

// One call's sheet over the list. Close, or a tap outside the sheet, shuts it.
function renderSheet(row) {
  const close = `data-action="toggle-audit" data-bill="${esc(row.billId)}" data-call="${row.callIndex}"`;
  return `<div class="sheet-backdrop" ${close}></div>
  <section class="sheet audit-sheet" role="dialog" aria-modal="true" aria-label="Transcript and data">
    <button type="button" class="sheet-close" ${close} title="Close">${icon('close')}<span class="sr">Close</span></button>
    <header class="audit-sheet-head"><strong>${esc(row.buyer)}</strong><span class="level l-${esc(row.confidence.level)}">${esc(LEVEL_LABELS[row.confidence.level])}</span></header>
    <p class="small"><strong>${esc(row.outcomeLabel)}.</strong> ${esc(row.description)}</p>
    <p class="muted small mono">${esc([row.time, row.language].filter(Boolean).join(' · '))}</p>
    ${renderDetails(row)}
  </section>`;
}

function renderDetails(row) {
  const note = row.ownerNote.length
    ? `<ol class="turns">${row.ownerNote.map((message) => renderLine('Owner', message, null)).join('')}</ol>`
    : '<p class="muted small">No owner\'s note is saved with this call.</p>';
  const fields = row.fields.map(([name, value]) => `<dt>${esc(name)}</dt><dd>${value === '' ? '<span class="muted">(empty)</span>' : esc(value)}</dd>`).join('');
  return `<div class="audit-details">
    <h4>Why ${esc(LEVEL_LABELS[row.confidence.level].toLowerCase())}</h4>
    <ul class="reasons small">${row.confidence.reasons.map((reason) => `<li>${esc(reason)}</li>`).join('')}</ul>
    <h4>Owner's note</h4>
    ${note}
    <h4>Transcript</h4>
    <ol class="turns">${row.turns.map(renderTurn).join('')}</ol>
    <h4>Saved fields</h4>
    <dl class="fields">${fields}</dl>
  </div>`;
}

// How a message was heard: typed, or by voice with or without the recognizer's score. Old turns may not say.
function heardAs(message) {
  if (message.silent || !message.source) return '';
  if (message.source === 'text') return 'typed';
  return typeof message.score === 'number' ? `voice, score ${message.score.toFixed(2)}` : 'voice, no score';
}

function renderLine(who, message, at) {
  const tag = heardAs(message);
  return `<li class="turn ${who === 'Owner' ? 'owner' : 'buyer'}">
    ${at === null ? '' : `<span class="time">${formatOffset(at)}</span>`}
    <div><span class="who">${who}</span>${esc(message.text)}${tag ? `<span class="heard">${esc(tag)}</span>` : ''}</div>
  </li>`;
}

function renderTurn(turn) {
  if (turn.who !== 'agent') return renderLine('Buyer', turn, turn.at);
  return `<li class="turn agent">
    <span class="time">${formatOffset(turn.at)}</span>
    <div><span class="who">KaasuPesu</span>${esc(turn.line.text)}${glossOf(turn.line)}</div>
  </li>`;
}
