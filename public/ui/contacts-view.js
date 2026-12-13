// The owner's phone, Contacts tab, a small CRM: every buyer KaasuPesu knows, by name, in one iOS card. Three rows of
// filter buttons pick buyers by language, by call state and by the month of their last activity. Each buyer has CRM
// tags: the language, the city, the call state, a bill past 45 days and an open promise. A tap opens the buyer's
// sheet, with jump buttons to their bills and their calls, and "Call now". State in, HTML out.
import { rupees, dayMonth, shortDate, INTENT_LABELS } from '/src/lines.js';
import { contactRows, contactDetail, filterContacts, CONTACT_LANGUAGES, CONTACT_STATES } from '/src/groups.js';
import { PERIODS } from '/src/audit-filters.js';
import { esc } from '/ui/parts.js';
import { statCell, icon } from '/ui/bills-view.js';

const LANGUAGE_NAMES = Object.freeze({ hi: 'Hindi', ta: 'Tamil', en: 'English' });
const money = (amount) => `₹${rupees(amount)}`;
const letter = (name) => esc(Array.from(name)[0] ?? '');

export function renderContacts(app) {
  const all = contactRows(app.contacts, app.bills, app.today);
  if (!all.length) return '<div class="list"><p class="empty">No contacts yet.</p></div>';
  const filters = { language: app.contactLanguage ?? 'all', state: app.contactState ?? 'all', period: app.contactPeriod ?? 'all' };
  const rows = filterContacts(all, filters, app.today);
  const list = rows.length
    ? `<section class="ios-card contacts" aria-label="Contacts">${rows.map(renderContact).join('')}</section>`
    : '<p class="empty">No buyers match these filters.</p>';
  const open = app.openContact ? contactDetail(app.openContact, app.contacts, app.bills, app.today) : null;
  return `<div class="list">${renderFilters(all, filters, app.today)}${list}</div>${open ? renderContactSheet(open) : ''}`;
}

// Three rows of iOS-style buttons. Each button counts the buyers that its own filter alone would show.
function renderFilters(rows, filters, today) {
  const row = (name, action, key, options) => `<div class="filters" role="group" aria-label="${name}">${options.map((o) => {
    const count = filterContacts(rows, { [key]: o.id }, today).length;
    return `<button type="button" class="chip" data-action="${action}" data-value="${o.id}" aria-pressed="${o.id === filters[key]}">${esc(o.label)}<span>${count}</span></button>`;
  }).join('')}</div>`;
  return row('Language', 'contact-language', 'language', CONTACT_LANGUAGES)
    + row('Calls', 'contact-state', 'state', CONTACT_STATES)
    + row('Last activity', 'contact-period', 'period', PERIODS);
}

// CRM tags: the language, the city, the call state, and two flags that need the owner's eye.
function tags(row) {
  return `<span class="tags">
    <span class="tag lang-${esc(row.language)}">${esc(LANGUAGE_NAMES[row.language] ?? row.language)}</span>
    ${row.city ? `<span class="tag">${esc(row.city)}</span>` : ''}
    <span class="tag state-${esc(row.stateId)}">${esc(row.state)}</span>
    ${row.pastLimit ? '<span class="tag risk">Past 45 days</span>' : ''}
    ${row.openPromise ? '<span class="tag promise">Promise due</span>' : ''}
  </span>`;
}

function renderContact(row) {
  const bills = `${row.bills} ${row.bills === 1 ? 'bill' : 'bills'}`;
  const due = row.due ? `<strong>${money(row.due)}</strong>` : '<strong class="none">Nothing due</strong>';
  return `<button type="button" class="contact" data-action="toggle-contact" data-contact="${esc(row.id)}">
    <span class="avatar" aria-hidden="true">${letter(row.name)}</span>
    <span class="who"><strong>${esc(row.name)}</strong><span>${esc(row.business)}</span>${tags(row)}</span>
    <span class="due">${due}<span class="count">${bills}</span></span>
  </button>`;
}

// One buyer's sheet: who they are, jump buttons to their bills and calls, their numbers, one card for each bill, and
// the owner's pause control. A buyer who asked not to be called gets no resume button: that wish is the buyer's.
function renderContactSheet(d) {
  const close = `data-action="toggle-contact" data-contact="${esc(d.id)}"`;
  const unpaid = d.billItems.find((item) => item.status !== 'Paid');
  const jump = (tab, iconName, label) => `<button type="button" class="jump" data-action="jump" data-value="${tab}" data-contact="${esc(d.id)}">${icon(iconName)}<span>${label}</span></button>`;
  const call = unpaid ? `<button type="button" class="jump primary" data-action="call-bill" data-bill="${esc(unpaid.id)}">${icon('call')}<span>Call now</span></button>` : '';
  const control = d.paused ? ['resume-calls', 'Resume calls'] : ['pause-calls', 'Pause calls'];
  const pause = d.doNotCall ? '' : `<div class="row"><button type="button" data-action="${control[0]}" data-contact="${esc(d.id)}">${control[1]}</button></div>`;
  return `<div class="sheet-backdrop" ${close}></div>
  <section class="sheet contact-sheet" role="dialog" aria-modal="true" aria-label="${esc(d.name)}">
    <button type="button" class="sheet-close" ${close} title="Close">${icon('close')}<span class="sr">Close</span></button>
    <header class="contact-head"><span class="avatar" aria-hidden="true">${letter(d.name)}</span>
      <span class="who"><strong>${esc(d.name)}</strong><span>${esc(d.business)}</span>${tags(d)}</span></header>
    <div class="jumps" role="group" aria-label="Open in another tab">${jump('bills', 'bill', 'Bills')}${jump('audit', 'calls', 'Calls')}${call}</div>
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
