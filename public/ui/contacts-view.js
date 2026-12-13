// The owner's phone, Contacts tab, a small CRM: every buyer KaasuPesu knows, by name, in one iOS card. Three rows of
// filter buttons pick buyers by language, by call state and by the month of their last activity. Each buyer has CRM
// tags: the language, the city, the call state, a bill past 45 days and an open promise. A tap opens the buyer's
// sheet, with jump buttons to their bills and their calls, and "Call now". State in, HTML out.
import { rupees, dayMonth, shortDate, INTENT_LABELS } from '/src/lines.js';
import { contactRows, contactDetail, filterContacts, CONTACT_LANGUAGES, CONTACT_STATES } from '/src/groups.js';
import { PERIODS } from '/src/audit-filters.js';
import { IMPORT_FILE, IMPORT_ROWS } from '/src/contact-entry.js';
import { esc } from '/ui/parts.js';
import { statCell, icon } from '/ui/bills-view.js';

const LANGUAGE_NAMES = Object.freeze({ hi: 'Hindi', ta: 'Tamil', en: 'English' });
const money = (amount) => `₹${rupees(amount)}`;
const letter = (name) => esc(Array.from(name)[0] ?? '');

export function renderContacts(app) {
  const all = contactRows(app.contacts, app.bills, app.today);
  const filters = { language: app.contactLanguage ?? 'all', state: app.contactState ?? 'all', period: app.contactPeriod ?? 'all' };
  const rows = filterContacts(all, { ...filters, search: app.contactSearch ?? '' }, app.today);
  const list = rows.length
    ? `<section class="ios-card contacts" aria-label="Contacts">${rows.map(renderContact).join('')}</section>`
    : `<p class="empty">${all.length ? 'No buyers match.' : 'No contacts yet.'}</p>`;
  const open = app.openContact ? contactDetail(app.openContact, app.contacts, app.bills, app.today) : null;
  const sheet = (app.filtersOpen && renderDrawer(app, all, filters, rows.length))
    || (app.contactForm && renderAddSheet(app)) || (app.importOpen && renderImportSheet(app)) || (open && renderContactSheet(open)) || '';
  return `<div class="list">${renderBar(app, filters)}${list}</div>${sheet}`;
}

// The filters that are on, as labels for the pills under the bar.
const FILTER_SETS = Object.freeze([['language', CONTACT_LANGUAGES], ['state', CONTACT_STATES], ['period', PERIODS]]);
function activeFilters(filters) {
  return FILTER_SETS.filter(([key]) => filters[key] !== 'all')
    .map(([key, options]) => ({ key, label: options.find((o) => o.id === filters[key])?.label ?? filters[key] }));
}

// A CRM bar: the search, the Filters button with the number of filters on, and the two ways to add buyers (by hand
// or by voice in one sheet, and a simulated bulk import). Under it, one removable pill for each filter that is on.
function renderBar(app, filters) {
  const active = activeFilters(filters);
  const note = app.contactNote && !app.contactForm ? `<p class="muted small" role="status">${esc(app.contactNote)}</p>` : '';
  const pill = (f) => `<button type="button" class="pill" data-action="clear-filter" data-value="${f.key}" aria-label="Remove the filter ${esc(f.label)}">${esc(f.label)}<span aria-hidden="true">×</span></button>`;
  const pills = active.length
    ? `<div class="pills" role="group" aria-label="Filters on">${active.map(pill).join('')}${active.length > 1 ? '<button type="button" class="pill clear" data-action="clear-filters">Clear all</button>' : ''}</div>`
    : '';
  return `<div class="crm-bar">
    <label class="search">${icon('search')}<input id="contact-search" type="search" value="${esc(app.contactSearch ?? '')}" placeholder="Search name, business or city" autocomplete="off" spellcheck="false" aria-label="Search buyers"></label>
    <button type="button" class="jump" data-action="open-filters">${icon('filter')}<span>Filters</span>${active.length ? `<b class="badge">${active.length}</b>` : ''}</button>
    <button type="button" class="jump primary" data-action="add-contact">${icon('plus')}<span>Add</span></button>
    <button type="button" class="jump icon-only" data-action="open-import" title="Import CSV" aria-label="Import CSV">${icon('import')}</button>
  </div>${pills}${note}`;
}

// Add a contact: say or type one line, KaasuPesu fills the fields, and the owner checks them and presses Save.
function renderAddSheet(app) {
  const f = app.contactForm;
  const listening = app.listening === 'contact';
  const field = (key, label, extra = '') => `<label class="field"><span>${label}</span><input name="${key}" value="${esc(f[key])}" autocomplete="off" spellcheck="false"${extra}></label>`;
  const options = Object.entries(LANGUAGE_NAMES).map(([id, label]) => `<option value="${id}"${f.language === id ? ' selected' : ''}>${label}</option>`).join('');
  return `<div class="sheet-backdrop" data-action="close-contact-form"></div>
  <section class="sheet add-sheet" role="dialog" aria-modal="true" aria-label="Add a contact">
    <button type="button" class="sheet-close" data-action="close-contact-form" title="Close">${icon('close')}<span class="sr">Close</span></button>
    <h3>Add a contact</h3>
    <p class="muted small">Say or type one line: name, business, city, language, phone. Check the fields, then press Save.</p>
    <div class="voice-fill">
      <button type="button" class="jump primary" data-action="contact-mic" aria-pressed="${listening}">${icon('mic')}<span>${listening ? 'Stop' : 'Speak'}</span></button>
      <input id="contact-say" value="${esc(f.heard)}" placeholder="Suresh, Suresh Textiles, Tiruppur, Tamil, 98400 12345" autocomplete="off" spellcheck="false" aria-label="The contact in one line">
      <button type="button" class="jump" data-action="contact-fill">Fill</button>
    </div>
    <form class="add-form" data-contact-form>
      ${field('name', 'Name')}${field('business', 'Business')}${field('city', 'City')}
      <label class="field"><span>Language</span><select name="language">${options}</select></label>
      ${field('phone', 'Phone (optional)', ' inputmode="numeric"')}
      <div class="row"><button type="submit">Save</button></div>
    </form>
    ${app.contactNote ? `<p class="hint" role="status">${esc(app.contactNote)}</p>` : ''}
  </section>`;
}

// The bulk import is simulated: the sheet shows a sample file, and Import adds its buyers. No file is read.
function renderImportSheet(app) {
  const names = new Set(app.contacts.map((contact) => contact.name.toLowerCase()));
  const fresh = IMPORT_ROWS.filter((row) => !names.has(row.name.toLowerCase())).length;
  const rows = IMPORT_ROWS.map((row) => `<tr><td>${esc(row.name)}</td><td>${esc(row.business)}</td><td>${esc(row.city)}</td><td>${LANGUAGE_NAMES[row.language]}</td></tr>`).join('');
  return `<div class="sheet-backdrop" data-action="close-import"></div>
  <section class="sheet import-sheet" role="dialog" aria-modal="true" aria-label="Import contacts">
    <button type="button" class="sheet-close" data-action="close-import" title="Close">${icon('close')}<span class="sr">Close</span></button>
    <h3>Import contacts</h3>
    <p class="muted small">${esc(IMPORT_FILE)} · ${IMPORT_ROWS.length} rows. This is a sample file: the import is simulated.</p>
    <div class="ios-card"><table class="import-table"><thead><tr><th>Name</th><th>Business</th><th>City</th><th>Language</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="row"><button type="button" data-action="import-contacts"${fresh ? '' : ' disabled'}>${fresh ? `Import ${fresh} contacts` : 'Already imported'}</button></div>
  </section>`;
}

// The filter panel slides in from the right. Each button counts the buyers that its own filter alone would show.
function renderDrawer(app, all, filters, shown) {
  const section = (title, action, key, options) => `<section class="drawer-part" aria-label="${title}"><h4>${title}</h4><div class="filters">${options.map((o) => {
    const count = filterContacts(all, { [key]: o.id }, app.today).length;
    return `<button type="button" class="chip" data-action="${action}" data-value="${o.id}" aria-pressed="${o.id === filters[key]}">${esc(o.label)}<span>${count}</span></button>`;
  }).join('')}</div></section>`;
  return `<div class="drawer-backdrop" data-action="close-filters"></div>
  <aside class="drawer${app.filtersSlide ? ' slide-in' : ''}" role="dialog" aria-modal="true" aria-label="Filter buyers">
    <header class="drawer-head"><strong>Filters</strong><button type="button" class="sheet-close" data-action="close-filters" title="Close">${icon('close')}<span class="sr">Close</span></button></header>
    ${section('Language', 'contact-language', 'language', CONTACT_LANGUAGES)}
    ${section('Calls', 'contact-state', 'state', CONTACT_STATES)}
    ${section('Last activity', 'contact-period', 'period', PERIODS)}
    <footer class="drawer-foot"><button type="button" class="jump" data-action="clear-filters">Clear all</button><button type="button" class="jump primary" data-action="close-filters">Show ${shown} ${shown === 1 ? 'buyer' : 'buyers'}</button></footer>
  </aside>`;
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
