// The owner's phone, Audit tab: one ruled row per call with its confidence level, and folded under it the reasons,
// the owner's note, the whole transcript and every saved field. State in, HTML out (the rows are src/audit.js).
import { auditCalls, auditTotals } from '/src/audit.js';
import { formatOffset } from '/src/flows.js';
import { esc, glossOf } from '/ui/parts.js';

const LEVEL_LABELS = { high: 'High', medium: 'Medium', low: 'Low' };

export function renderAudit(app) {
  const rows = auditCalls(app);
  if (!rows.length) {
    return '<div class="list audit"><p class="muted small">No calls yet. Each call KaasuPesu makes is listed here, with how sure it can be of what it captured.</p></div>';
  }
  const t = auditTotals(rows);
  return `<div class="list audit">
    <p class="muted small">${t.calls} ${t.calls === 1 ? 'call' : 'calls'} · High ${t.high} · Medium ${t.medium} · Low ${t.low}.
      Rules set the level: low for no clear answer, medium when KaasuPesu asked again or a needed detail is empty.
      Fixed lines write the summary. No model writes it.</p>
    ${rows.map((row) => renderRow(app, row)).join('')}
  </div>`;
}

function renderRow(app, row) {
  const key = `${row.billId}:${row.callIndex}`;
  const open = app.openAudit === key;
  const meta = [row.time, row.language, row.auto ? 'automatic follow-up' : null,
    row.speechScore === null ? null : `lowest speech score ${row.speechScore.toFixed(2)}`].filter(Boolean);
  return `<article class="audit-row" data-audit="${esc(key)}">
    <header><strong>${esc(row.buyer)}</strong><span class="level l-${esc(row.confidence.level)}">${esc(LEVEL_LABELS[row.confidence.level])}</span></header>
    <p class="small"><strong>${esc(row.outcomeLabel)}.</strong> ${esc(row.description)}</p>
    <p class="muted small mono">${meta.map(esc).join(' · ')}</p>
    <button type="button" class="ghost" data-action="toggle-audit" data-bill="${esc(row.billId)}" data-call="${row.callIndex}" aria-expanded="${open}">${open ? 'Hide details' : 'Transcript and data'}</button>
    ${open ? renderDetails(row) : ''}
  </article>`;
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
