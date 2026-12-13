// The owner's phone, Bills tab: this demo's numbers and one ruled row per bill with its calls folded under it.
// The borrowing rate and the UPI ID are on the Settings tab (settings-view.js). State in, HTML out.
import { OWNER, rupees, dayMonth, shortDate } from '/src/lines.js';
import { daysBetween } from '/src/parse.js';
import { billStatus, legalLineApplies } from '/src/flows.js';
import { billStats } from '/src/stats.js';
import { interestDue } from '/src/interest.js';
import { roiStats, NATIONAL_AVERAGE_DAYS } from '/src/roi.js';
import { billPage } from '/src/invoice.js';
import { BILL_GROUPS, BILL_FILTERS, billGroup, groupCounts } from '/src/groups.js';
import { complaintReady, buildComplaint, complaintText } from '/src/complaint.js';
import { esc, contactOf, renderSummary, renderTurn, renderFocus } from '/ui/parts.js';

const PAISE = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
export const longDate = (iso) => `${shortDate(iso)} ${iso.slice(0, 4)}`;

// Bills in five groups: Active calls, Unpaid, Call back, Paused and Paid. The bill page opens as a sheet over the list.
// The groups are in src/groups.js. A row of buttons shows one group, or all of them; the bills of a group sit in one
// iOS card.
export function renderBills(app) {
  const filter = BILL_FILTERS.includes(app.billFilter) ? app.billFilter : 'all';
  const shown = BILL_GROUPS.filter((group) => filter === 'all' || group.id === filter);
  const pool = app.focusContact ? app.bills.filter((bill) => bill.contactId === app.focusContact) : app.bills; // after a jump from Contacts
  const groups = shown.map(({ id, label }) => {
    const bills = pool.filter((bill) => billGroup(bill, contactOf(app, bill.contactId), app.today) === id);
    if (!bills.length) return filter === 'all' ? '' : '<p class="empty">No bills here.</p>';
    return `<h3 class="group-head">${label}<span>${bills.length}</span></h3><div class="ios-card bill-group">${bills.map((bill) => renderBill(app, bill)).join('')}</div>`;
  }).join('');
  const rows = app.bills.length ? `${renderFocus(app)}${renderFilters(app, pool, filter)}${groups}` : '<p class="empty">No bills yet.</p>';
  const sheetBill = app.bills.find((bill) => bill.id === app.openBillPage);
  return `<div class="list">${renderNumbers(app)}${renderRoi(app)}${rows}</div>${sheetBill ? renderBillSheet(app, sheetBill) : ''}`;
}

// One row of iOS-style buttons: "All", then each group, with its count. The pressed button is the group on show.
function renderFilters(app, pool, filter) {
  const counts = groupCounts(pool, app.contacts, app.today);
  const chip = (id, label) => `<button type="button" class="chip" data-action="bill-filter" data-value="${id}" aria-pressed="${id === filter}">${label}<span>${counts[id]}</span></button>`;
  return `<div class="filters" role="group" aria-label="Show bills">${chip('all', 'All')}${BILL_GROUPS.map(({ id, label }) => chip(id, label)).join('')}</div>`;
}

// Small line icons for the action keys: drawn here, so no icon font or image file is needed.
const ICONS = Object.freeze({
  call: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  bill: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  paid: '<path d="M20 6 9 17l-5-5"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  resume: '<path d="M8 5v14l11-7z"/>',
  calls: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  complaint: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  filter: '<path d="M4 5h16l-6 8v6l-4-2v-4z"/>',
  import: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  users: '<path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21a7 7 0 0 1 14 0M17 3a4 4 0 0 1 0 8M22 21a6 6 0 0 0-4-5.6"/>',
});
export const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

// One action key: an icon with a short caption under it, iOS style. The caption is also the button's name.
function actionKey(action, label, iconName, data, primary = false) {
  const attrs = Object.entries(data).map(([name, value]) => ` data-${name}="${esc(value)}"`).join('');
  return `<button type="button" class="ikey${primary ? ' primary' : ''}" data-action="${action}"${attrs} title="${esc(label)}">${icon(iconName)}<span>${esc(label)}</span></button>`;
}

function renderBillSheet(app, bill) {
  const contact = contactOf(app, bill.contactId);
  return `<div class="sheet-backdrop" data-action="toggle-billpage" data-bill="${esc(bill.id)}"></div>
  <section class="sheet" role="dialog" aria-modal="true" aria-label="Bill page">
    <button type="button" class="sheet-close" data-action="toggle-billpage" data-bill="${esc(bill.id)}" title="Close">${icon('close')}<span class="sr">Close</span></button>
    ${renderBillPage(app, bill, contact)}
  </section>`;
}

// A stat in a card: a short label, then the value in the page's own font. An empty value is quiet, never loud.
export function statCell(label, value, { tone = '', empty = 'None yet' } = {}) {
  const isEmpty = value === null || value === undefined;
  const cls = isEmpty ? ' empty' : (tone ? ` ${tone}` : '');
  return `<p><span class="k">${esc(label)}</span><span class="v${cls}">${esc(isEmpty ? empty : value)}</span></p>`;
}
export const cardHead = (title, tag) => `<p class="card-head"><strong><span class="dot" aria-hidden="true"></span>${esc(title)}</strong><span class="tag">${esc(tag)}</span></p>`;
const toneOf = (n) => (n > 0 ? 'good' : n < 0 ? 'bad' : ''); // the words ("sooner", "extra cost") say it too

// One card from billStats: what is still owed, how fast bills are paid and how many promises were kept.
function renderNumbers(app) {
  const s = billStats(app.bills, app.today);
  return `<section class="numbers" aria-label="This demo's numbers">
    ${cardHead('At a glance', longDate(app.today))}
    ${statCell('Outstanding', `₹${rupees(s.outstanding)}`)}${statCell('Avg days to pay', s.avgDaysToPay === null ? null : `${s.avgDaysToPay} days`)}${statCell('Promises kept', `${s.promisesKept} of ${s.promisesMade}`)}
  </section>`;
}

// The ROI meter card: what chasing brought back, against the national average, and the interest saved at the
// owner's own rate. No rate typed means no interest figure.
function renderRoi(app) {
  const rate = app.settings.borrowRatePercent ?? null;
  const r = roiStats(app.bills, rate);
  const days = Math.abs(r.daysSaved ?? 0);
  const sooner = r.daysSaved === null ? null
    : r.daysSaved === 0 ? 'On average'
      : `${days} ${days === 1 ? 'day' : 'days'} ${r.daysSaved > 0 ? 'sooner' : 'later'}`;
  const interest = r.interestSaved === null ? null
    : `₹${rupees(Math.abs(r.interestSaved))}${r.interestSaved < 0 ? ' extra cost' : ''}`;
  return `<section class="numbers roi" aria-label="ROI meter">
    ${cardHead('ROI meter', 'Estimate')}
    ${statCell('Recovered', `₹${rupees(r.recovered)}`)}
    ${statCell(`Paid vs ${NATIONAL_AVERAGE_DAYS}-day average`, sooner, { tone: toneOf(r.daysSaved) })}
    ${statCell(rate === null ? 'Interest saved' : `Interest saved at ${rate}%`, interest, { tone: toneOf(r.interestSaved), empty: rate === null ? 'Set your rate in Settings' : 'None yet' })}
    <p class="roi-note">A bill counts when it is marked paid, even on the buyer's word: nothing checks a bank. The ${NATIONAL_AVERAGE_DAYS} days is the national average (Recordent, 2026). Simple interest at your own rate.</p>
  </section>`;
}

function renderBill(app, bill) {
  const contact = contactOf(app, bill.contactId);
  const status = billStatus(bill, app.today);
  const open = app.openBill === bill.id;
  const promised = bill.promisedDate ? ` · promised ${dayMonth(bill.promisedDate)}` : '';
  const calledBefore = bill.calls.length > 0 || Boolean(bill.promisedDate);
  const records = open ? bill.calls.map((record, i) => renderCallRecord(app, bill, record, i)).join('') : '';
  const toggle = bill.calls.length
    ? actionKey('toggle-bill', open ? 'Hide calls' : `Calls (${bill.calls.length})`, 'calls', { bill: bill.id })
    : '';
  const ready = complaintReady({ bill, contact, owner: OWNER, today: app.today }).ready;
  return `<article class="card bill">
    <header>
      <div><strong>${esc(contact.name)}</strong> · ${esc(contact.business)}</div>
      <span class="status s-${status.toLowerCase().replace(/\s+/g, '-')}">${esc(status)}</span>
    </header>
    <p><span class="amt">₹${rupees(bill.amount)}</span> <span class="meta">billed ${dayMonth(bill.billDate)} · ${daysBetween(bill.billDate, app.today)} days${promised}${bill.invoiceNo ? ` · invoice ${esc(bill.invoiceNo)}` : ''}</span></p>
    ${renderInterest(app, bill)}${renderFlags(app, bill, contact)}
    <div class="keys">
      ${actionKey('call-bill', calledBefore ? 'Call again' : 'Call', 'call', { bill: bill.id }, true)}
      ${actionKey('toggle-billpage', 'Bill page', 'bill', { bill: bill.id })}
      ${renderControls(bill, contact)}
      ${toggle}
      ${ready ? actionKey('toggle-complaint', 'Complaint draft', 'complaint', { bill: bill.id }) : ''}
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
  const paid = bill.paid ? '' : actionKey('mark-paid', 'Mark paid', 'paid', { bill: bill.id });
  const pause = contact.paused
    ? actionKey('resume-calls', 'Resume calls', 'resume', { contact: contact.id })
    : actionKey('pause-calls', 'Pause calls', 'pause', { contact: contact.id });
  return `${paid}${pause}`;
}

// The bill as a page, with the optional invoice number the owner types. Simulated like the WhatsApp message: nothing is sent.
function renderBillPage(app, bill, contact) {
  const page = billPage({ bill, contact, owner: OWNER, today: app.today, upiId: app.settings.upiId });
  const note = app.invoiceNote?.billId === bill.id ? app.invoiceNote : null;
  const value = note?.ok === false ? note.typed : (bill.invoiceNo ?? ''); // a refused number stays to be fixed
  const rows = page.rows.map(([label, text]) => `<tr><th scope="row">${esc(label)}</th><td>${esc(text)}</td></tr>`).join('');
  return `<section class="billpage" aria-label="Bill page">
    <p><strong>${esc(page.title)}</strong> · ${esc(page.supplier)} to ${esc(page.buyer)}</p>
    <table><tbody>${rows}</tbody></table>
    <form class="upi" data-invoice data-bill="${esc(bill.id)}">
      <label for="invoice-${esc(bill.id)}">Invoice number (optional)</label>
      <div class="row">
        <input id="invoice-${esc(bill.id)}" name="invoice" value="${esc(value)}" placeholder="for example LF-2026/118" autocomplete="off" spellcheck="false">
        <button type="submit">Save</button>
      </div>
      ${note ? `<p class="${note.ok ? 'muted small' : 'hint'}" role="status">${esc(note.text)}</p>` : ''}
    </form>
  </section>`;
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

