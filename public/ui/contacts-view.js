// The owner's phone, Contacts tab: every buyer KaasuPesu knows, by name, in one iOS card. Each row shows what the
// buyer owes and whether KaasuPesu may call them. A tap opens the buyer's sheet: their numbers and one card for each
// bill, with its last call. Close, or a tap outside the sheet, shuts it. State in, HTML out.
import { rupees, dayMonth, shortDate, INTENT_LABELS } from '/src/lines.js';
import { contactRows, contactDetail } from '/src/groups.js';
import { esc } from '/ui/parts.js';
import { statCell, icon } from '/ui/bills-view.js';

const LANGUAGES = Object.freeze({ hi: 'Hindi', ta: 'Tamil', en: 'English' });
const money = (amount) => `₹${rupees(amount)}`;
const letter = (name) => esc(Array.from(name)[0] ?? '');
const placeOf = (row) => [row.business, row.city].filter(Boolean).map(esc).join(' · ');

export function renderContacts(app) {
  const rows = contactRows(app.contacts, app.bills);
  const list = rows.length
    ? `<section class="ios-card contacts" aria-label="Contacts">${rows.map(renderContact).join('')}</section>`
    : '<p class="empty">No contacts yet.</p>';
  const open = app.openContact ? contactDetail(app.openContact, app.contacts, app.bills, app.today) : null;
  return `<div class="list">${list}</div>${open ? renderContactSheet(open) : ''}`;
}

function renderContact(row) {
  const bills = `${row.bills} ${row.bills === 1 ? 'bill' : 'bills'}`;
  const due = row.due ? `<strong>${money(row.due)}</strong>` : '<strong class="none">Nothing due</strong>';
  return `<button type="button" class="contact" data-action="toggle-contact" data-contact="${esc(row.id)}">
    <span class="avatar" aria-hidden="true">${letter(row.name)}</span>
    <span class="who"><strong>${esc(row.name)}</strong><span>${placeOf(row)}</span><span>${LANGUAGES[row.language] ?? ''} · ${bills}</span></span>
    <span class="due">${due}<span class="state${row.mayCall ? '' : ' off'}">${esc(row.state)}</span></span>
  </button>`;
}

// One buyer's sheet: who they are, their numbers, one card for each bill, and the owner's pause control. A buyer who
// asked not to be called gets no resume button: that wish is the buyer's.
function renderContactSheet(d) {
  const close = `data-action="toggle-contact" data-contact="${esc(d.id)}"`;
  const control = d.paused ? ['resume-calls', 'Resume calls'] : ['pause-calls', 'Pause calls'];
  const pause = d.doNotCall ? '' : `<div class="row"><button type="button" data-action="${control[0]}" data-contact="${esc(d.id)}">${control[1]}</button></div>`;
  return `<div class="sheet-backdrop" ${close}></div>
  <section class="sheet contact-sheet" role="dialog" aria-modal="true" aria-label="${esc(d.name)}">
    <button type="button" class="sheet-close" ${close} title="Close">${icon('close')}<span class="sr">Close</span></button>
    <header class="contact-head"><span class="avatar" aria-hidden="true">${letter(d.name)}</span>
      <span class="who"><strong>${esc(d.name)}</strong><span>${placeOf(d)}</span><span>${LANGUAGES[d.language] ?? ''} · ${esc(d.state)}</span></span></header>
    <section class="numbers" aria-label="Totals">${statCell('Due', money(d.due))}${statCell('Paid', money(d.paidTotal))}${statCell('Calls', String(d.callCount))}</section>
    ${d.billItems.map(renderBillItem).join('') || '<p class="empty">No bills yet.</p>'}
    ${pause}
  </section>`;
}

function renderBillItem(item) {
  const facts = [`billed ${dayMonth(item.billDate)}`, `${item.days} days`,
    item.promisedDate ? `promised ${dayMonth(item.promisedDate)}` : '', item.invoiceNo ? `invoice ${esc(item.invoiceNo)}` : '']
    .filter(Boolean).join(' · ');
  const call = item.lastCall
    ? `Last call${item.lastCall.date ? ` ${shortDate(item.lastCall.date)}` : ''}: ${esc(INTENT_LABELS[item.lastCall.outcome] ?? 'Unclear')}`
    : 'Not called yet';
  return `<article class="ios-card bill-item">
    <span class="bill-item-top"><strong>${money(item.amount)}</strong><span class="status">${esc(item.status)}</span></span>
    <span class="muted small">${facts}</span>
    <span class="muted small">${call}</span>
  </article>`;
}
