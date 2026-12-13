// The owner's phone, Agents tab: the five agents that collect the information for one chase, what each has so far,
// what it runs on, and its fallback when it fails. State in, HTML out (the board itself is src/agents.js).
import { agentBoard } from '/src/agents.js';
import { esc } from '/ui/parts.js';

const STATUS_LABELS = { waiting: 'Waiting', working: 'Working', done: 'Done' };

export function renderAgents(app) {
  const board = agentBoard(app);
  return `<div class="list agents">
    <p class="muted small">Five agents collect the information for each chase. Each card shows what it has, what it runs on, and its fallback.</p>
    ${board.map(renderAgent).join('')}
  </div>`;
}

function renderAgent(agent, index) {
  const rows = agent.collected.map(([label, value]) => `<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`).join('');
  return `<article class="card agent" data-agent="${esc(agent.id)}">
    <header><strong>${index + 1}. ${esc(agent.name)}</strong><span class="status s-${esc(agent.status)}">${esc(STATUS_LABELS[agent.status])}</span></header>
    <p class="muted small">${esc(agent.job)} · ${esc(agent.runsOn)}</p>
    ${rows ? `<dl>${rows}</dl>` : '<p class="muted small">Nothing collected yet.</p>'}
    ${agent.needs ? `<p class="hint">Still needs ${esc(agent.needs)}.</p>` : ''}
    <p class="fallback small"><strong>Fallback:</strong> ${esc(agent.fallback)}</p>
  </article>`;
}
