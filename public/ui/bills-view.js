// The owner's phone, Bills tab: this demo's numbers, one ruled row per bill with its calls folded under it, and the
// owner's UPI ID for the Pay now link. State in, HTML out.
import { OWNER, rupees, dayMonth, shortDate } from '/src/lines.js';
import { daysBetween } from '/src/parse.js';
import { billStatus, legalLineApplies } from '/src/flows.js';
import { billStats } from '/src/stats.js';
import { interestDue } from '/src/interest.js';
import { complaintReady, buildComplaint, complaintText } from '/src/complaint.js';
import { esc, contactOf, renderSummary, renderTurn } from '/ui/parts.js';

const PAISE = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
export const longDate = (iso) => `${shortDate(iso)} ${iso.slice(0, 4)}`;

export function renderBills(app) {
  const rows = app.bills.length ? app.bills.map((bill) => renderBill(app, bill)).join('') : '<p class="empty">No bills yet.</p>';
  return `<div class="list">${renderNumbers(app)}${rows}${renderUpiSetting(app)}</div>`;
}

// One row from billStats: what is still owed, how fast bills are paid and how many promises were kept.
function renderNumbers(app) {
  const s = billStats(app.bills, app.today);
  const avg = s.avgDaysToPay === null ? 'None' : `${s.avgDaysToPay} days`;
  const cell = (label, value, cls = '') => `<p><span class="k">${label}</span><span class="v${cls}">${esc(value)}</span></p>`;
  return `<div class="numbers" aria-label="This demo's numbers">
    ${cell('Outstanding', `₹${rupees(s.outstanding)}`, ' amt')}${cell('Avg days to pay', avg)}${cell('Promises kept', `${s.promisesKept} of ${s.promisesMade}`)}
  </div>`;
}

function renderBill(app, bill) {
  const contact = contactOf(app, bill.contactId);
  const status = billStatus(bill, app.today);
  const open = app.openBill === bill.id;
  const promised = bill.promisedDate ? ` · promised ${dayMonth(bill.promisedDate)}` : '';
  const calledBefore = bill.calls.length > 0 || Boolean(bill.promisedDate);
  const records = open ? bill.calls.map((record, i) => renderCallRecord(app, bill, record, i)).join('') : '';
  const toggle = bill.calls.length
    ? `<button type="button" class="ghost" data-action="toggle-bill" data-bill="${esc(bill.id)}">${open ? 'Hide calls' : `Calls (${bill.calls.length})`}</button>`
    : '';
  const ready = complaintReady({ bill, contact, owner: OWNER, today: app.today }).ready;
  return `<article class="card bill">
    <header>
      <div><strong>${esc(contact.name)}</strong> · ${esc(contact.business)}</div>
      <span class="status s-${status.toLowerCase().replace(/\s+/g, '-')}">${esc(status)}</span>
    </header>
    <p><span class="amt">₹${rupees(bill.amount)}</span> <span class="meta">billed ${dayMonth(bill.billDate)} · ${daysBetween(bill.billDate, app.today)} days${promised}</span></p>
    ${renderInterest(app, bill)}${renderFlags(app, bill, contact)}
    <div class="row">
      <button type="button" data-action="call-bill" data-bill="${esc(bill.id)}">${calledBefore ? 'Call again' : 'Call'}</button>
      ${toggle}
      ${renderControls(bill, contact)}
      ${ready ? `<button type="button" class="ghost" data-action="toggle-complaint" data-bill="${esc(bill.id)}">Complaint draft</button>` : ''}
    </div>
    ${ready && app.openComplaint === bill.id ? renderComplaint(app, bill, contact) : ''}
    ${records}
  </article>`;
}

// Interest under the MSME law, for an unpaid bill the law covers, past the limit. An estimate, never spoken.
function renderInterest(app, bill) {
  if (bill.paid || !legalLineApplies(bill, OWNER, app.today)) return '';
  const due = interestDue({ amount: bill.amount, billDate: bill.billDate, today: app.today });
  if (!due.applies) return '';
  const amount = due.interest.toLocaleString('en-IN', PAISE);
  return `<p class="interest">Interest (estimate): <span class="amt">₹${amount}</span> since ${dayMonth(due.from)}, at ${due.yearlyRatePercent}% a year</p>`;
}

function renderFlags(app, bill, contact) {
  const flags = [
    contact.doNotCall ? 'Asked not to call' : '',
    contact.paused ? 'Paused' : '',
    bill.paid && bill.paidDate ? `Paid ${longDate(bill.paidDate)}${bill.paidSource === 'owner' ? ', marked by you' : ''}` : '',
    bill.complaint ? `Complaint draft approved ${longDate(bill.complaint.approvedOn)}` : '',
  ].filter(Boolean);
  return flags.map((flag) => `<p class="flag">${esc(flag)}</p>`).join('');
}

function renderControls(bill, contact) {
  const paid = bill.paid ? '' : `<button type="button" class="ghost" data-action="mark-paid" data-bill="${esc(bill.id)}">Mark paid</button>`;
  const pause = contact.paused
    ? `<button type="button" class="ghost" data-action="resume-calls" data-contact="${esc(contact.id)}">Resume calls</button>`
    : `<button type="button" class="ghost" data-action="pause-calls" data-contact="${esc(contact.id)}">Pause calls</button>`;
  return `${paid}${pause}`;
}

// The draft for the MSME ODR portal, for the owner to read and approve. Nothing is filed.
function renderComplaint(app, bill, contact) {
  const text = complaintText(buildComplaint({ bill, contact, owner: OWNER, today: app.today }));
  const approve = bill.complaint
    ? ''
    : `<button type="button" data-action="approve-complaint" data-bill="${esc(bill.id)}">Approve draft</button>`;
  return `<section class="complaint" aria-label="Complaint draft">
    <pre>${esc(text)}</pre>
    <p class="filed">Nothing is filed.</p>
    ${approve}
  </section>`;
}

function renderCallRecord(app, bill, record, index) {
  const turns = record.turns.map((turn, i) => renderTurn(turn, i, 'record', bill.id, index)).join('');
  return `${renderSummary(app, bill, record, index)}<ol class="turns">${turns}</ol>`;
}

// The owner's own UPI ID turns the WhatsApp bill's "Pay now (UPI)" into a real upi://pay link.
function renderUpiSetting(app) {
  const note = app.upiNote ? `<p class="${app.upiNote.ok ? 'muted small' : 'hint'}" role="status">${esc(app.upiNote.text)}</p>` : '';
  const value = app.upiNote?.ok === false ? app.upiNote.typed : app.settings.upiId; // a refused ID stays to be fixed
  return `<form class="upi" data-upi>
    <label for="upi-id">Your UPI ID, for the Pay now link in the WhatsApp bill</label>
    <div class="row">
      <input id="upi-id" name="upi" value="${esc(value)}" placeholder="name@bank" autocomplete="off" spellcheck="false">
      <button type="submit">Save</button>
    </div>
    ${note}
  </form>`;
}
