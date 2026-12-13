// The owner's phone, Dashboard tab: a greeting, the day's headline and whom to call, then the owner's numbers in one
// place (src/dashboard.js), in the same iOS cards as Bills. The bars are plain HTML: one hue for the amounts, and the warning colour, with the words "past limit", for
// bills past the 45-day MSME limit. Each bar has its value in words, and a tooltip. State in, HTML out.
import { rupees, shortDate, OWNER } from '/src/lines.js';
import { ownerDashboard, ownerBrief, briefKey } from '/src/dashboard.js';
import { esc } from '/ui/parts.js';
import { statCell, cardHead, longDate, icon } from '/ui/bills-view.js';

const money = (amount) => `₹${rupees(amount)}`;

export function renderDashboard(app) {
  const d = ownerDashboard(app);
  const groupRows = d.groups.map((g) => ({ label: g.label, value: g.amount, text: `${g.count} · ${money(g.amount)}`, group: g.id }));
  const ageRows = d.aging.map((a) => ({ label: a.label, value: a.amount, text: `${a.count} · ${money(a.amount)}`, warn: a.pastLimit }));
  return `<div class="list">
    ${renderBrief(app, ownerBrief(app, new Date().getHours()))}
    ${renderKpis(app, d.kpis)}
    <div class="dash-grid">
      ${barCard('Bills by group', 'tap a bar', groupRows)}
      ${barCard('Age of unpaid bills', 'MSME limit: 45 days', ageRows)}
      ${listCard('Promises due', d.promisesDue.map((p) => [p.name, `${shortDate(p.date)} · ${money(p.amount)}`, p.contactId]), 'No open promises.')}
      ${listCard('Top dues', d.topDues.map((t) => [t.name, money(t.due), t.id]), 'Nothing is due.')}
    </div>
  </div>`;
}

// The brief: the greeting for the clock's hour, a good word, the headline and whom to call today. GPT may word the
// good word and the headline (app.aiBrief, when its key matches these facts); the names, amounts and buttons are the
// rules' own.
function renderBrief(app, brief) {
  const ai = app.aiBrief?.key === briefKey(brief.facts) ? app.aiBrief : null;
  const more = brief.toCall - brief.calls.length;
  const row = (c) => `<li>
      <div class="who"><strong>${esc(c.name)}</strong><span>${esc(c.business)} · ${money(c.amount)}</span>
        <em class="${c.pastLimit ? 'warn' : ''}">${esc(c.label)}${c.pastLimit && c.reason !== 'legal_limit' ? ' · past 45 days' : ''}</em></div>
      <button type="button" class="jump primary" data-action="call-bill" data-bill="${esc(c.billId)}">${icon('call')}<span>Call</span></button>
    </li>`;
  return `<section class="ios-card brief" aria-label="Today">
    <p class="brief-meta">${esc(OWNER.business)} · ${esc(longDate(app.today))}</p>
    <h2 class="brief-hello">${esc(brief.greeting)}</h2>
    <p class="brief-word">${esc(ai?.goodWord ?? brief.goodWord)}</p>
    <p class="brief-headline">${esc(ai?.headline ?? brief.headline)}</p>
    <p class="brief-source">${ai ? 'Worded by GPT and checked by code. The list below comes from your bills.' : 'From your bills, by the built-in rules.'}</p>
    <h3 class="brief-title">Whom to call today</h3>
    ${brief.calls.length ? `<ul class="call-list">${brief.calls.map(row).join('')}</ul>` : '<p class="empty">Nobody needs a call today.</p>'}
    ${more > 0 ? `<p class="brief-more">${more} more on Bills.</p>` : ''}
  </section>`;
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
