// The owner's phone, Dashboard tab: the owner's numbers in one place (src/dashboard.js), in the same iOS cards as
// Bills. The bars are plain HTML: one hue for the amounts, and the warning colour, with the words "past limit", for
// bills past the 45-day MSME limit. Each bar has its value in words, and a tooltip. State in, HTML out.
import { rupees, shortDate } from '/src/lines.js';
import { ownerDashboard } from '/src/dashboard.js';
import { esc } from '/ui/parts.js';
import { statCell, cardHead, longDate, icon } from '/ui/bills-view.js';

const money = (amount) => `₹${rupees(amount)}`;

export function renderDashboard(app) {
  const d = ownerDashboard(app);
  const groupRows = d.groups.map((g) => ({ label: g.label, value: g.amount, text: `${g.count} · ${money(g.amount)}`, group: g.id }));
  const ageRows = d.aging.map((a) => ({ label: a.label, value: a.amount, text: `${a.count} · ${money(a.amount)}`, warn: a.pastLimit }));
  return `<div class="list">
    ${renderActions()}
    ${renderKpis(app, d.kpis)}
    <div class="dash-grid">
      ${barCard('Bills by group', 'tap a bar', groupRows)}
      ${barCard('Age of unpaid bills', 'MSME limit: 45 days', ageRows)}
      ${listCard('Promises due', d.promisesDue.map((p) => [p.name, `${shortDate(p.date)} · ${money(p.amount)}`, p.contactId]), 'No open promises.')}
      ${listCard('Top dues', d.topDues.map((t) => [t.name, money(t.due), t.id]), 'Nothing is due.')}
    </div>
  </div>`;
}

// Buttons to the other tabs, so the owner can start any job from the Dashboard.
function renderActions() {
  const go = (tab, iconName, label, primary = false) => `<button type="button" class="jump${primary ? ' primary' : ''}" data-action="go-tab" data-value="${tab}">${icon(iconName)}<span>${label}</span></button>`;
  return `<div class="jumps" role="group" aria-label="Go to">
    ${go('owner', 'chat', 'New note', true)}${go('bills', 'bill', 'Bills')}${go('contacts', 'users', 'Contacts')}
    <button type="button" class="jump" data-action="add-contact">${icon('plus')}<span>Add contact</span></button>
    ${go('audit', 'calls', 'Audit')}
  </div>`;
}

function renderKpis(app, k) {
  return `<section class="numbers" aria-label="Overview">
    ${cardHead('Overview', longDate(app.today))}
    ${statCell('Outstanding', money(k.outstanding))}
    ${statCell('Past 45 days', k.pastLimit ? money(k.pastLimit) : null, { tone: 'bad', empty: 'None' })}
    ${statCell('Recovered', money(k.recovered), { tone: k.recovered ? 'good' : '' })}
    ${statCell('Avg days to pay', k.avgDaysToPay === null ? null : `${k.avgDaysToPay} days`)}
    ${statCell('Promises kept', `${k.promisesKept} of ${k.promisesMade}`)}
    ${statCell('Follow-ups due', String(k.followUpsDue))}
  </section>`;
}

// A bar list: one row for each item, the bar as long as its share of the largest amount.
function barCard(title, tag, rows) {
  const max = Math.max(0, ...rows.map((row) => row.value));
  const bar = (row) => {
    const pct = max ? Math.round((row.value / max) * 100) : 0;
    const inner = `<span class="bar-label">${esc(row.label)}${row.warn ? '<em>past limit</em>' : ''}</span>
      <span class="bar-track"><i style="width:${pct}%"></i></span>
      <span class="bar-value">${esc(row.text)}</span>`;
    const title = esc(`${row.label}: ${row.text}`);
    // A group's bar opens Bills with that group; an age bar has no group to open.
    return row.group
      ? `<li><button type="button" class="bar-row" data-action="dash-group" data-value="${esc(row.group)}" title="${title}">${inner}</button></li>`
      : `<li class="bar-row${row.warn ? ' warn' : ''}" title="${title}">${inner}</li>`;
  };
  return `<section class="ios-card dash-card" aria-label="${esc(title)}">${cardHead(title, tag)}<ul class="bars">${rows.map(bar).join('')}</ul></section>`;
}

function listCard(title, rows, empty) {
  const items = rows.length
    ? `<ul class="dash-list">${rows.map(([name, value, contactId]) => `<li><button type="button" class="dash-row" data-action="jump" data-value="bills" data-contact="${esc(contactId)}"><span>${esc(name)}</span><strong>${esc(value)}</strong></button></li>`).join('')}</ul>`
    : `<p class="empty">${esc(empty)}</p>`;
  return `<section class="ios-card dash-card" aria-label="${esc(title)}">${cardHead(title, '')}${items}</section>`;
}
