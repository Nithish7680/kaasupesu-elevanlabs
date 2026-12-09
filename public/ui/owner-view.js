// The owner's phone, Owner chat tab, and the five steps of the story beside the phones. State in, HTML out.
import { OWNER_SCRIPT } from '/src/lines.js';
import { esc, chip, glossOf, billOf, renderSummary } from '/ui/parts.js';

// The five steps of the story, beside the phones, so a viewer always knows where the demo is.
const STORY = ['The owner speaks a note', 'KaasuPesu reads it back', 'KaasuPesu calls the buyer', 'The bill goes on WhatsApp', 'The owner gets the summary'];

export function renderOwner(app) {
  const required = app.owner.textBoxRequired;
  const listening = app.listening === 'owner';
  return `
    <section class="chat" aria-label="Owner chat">${app.chat.map((item) => renderChatItem(app, item)).join('')}</section>
    <div class="chips" aria-label="Quick inputs">
      ${chip('owner-say', OWNER_SCRIPT, 'Say the script')}
      ${['Aamaa', 'Illa', 'hmm'].map((word) => chip('owner-say', word, word)).join('')}
      ${chip('owner-silence', '', 'Failed recording')}
    </div>
    ${required ? '<p class="hint">Couldn\'t hear you twice. Type below.</p>' : ''}
    <form class="composer" data-form="owner">
      ${flowHint(app)}
      <input name="text" autocomplete="off" aria-label="Type a message" placeholder="Speak or type here"${required ? ' class="attention"' : ''}>
      <button type="submit"${app.busy ? ' disabled' : ''}>Send</button>
      <button type="button" class="mic${listening ? ' live' : ''}" data-hold="owner">${listening ? 'Listening…' : 'No Wispr Flow? Hold to talk'}</button>
    </form>`;
}

// Wispr Flow, the dictation app, types into whichever box has the cursor. Without GPT reading, the rules read only
// English letters, so the hint promises languages only when GPT is on.
export function flowHint(app) {
  const languages = app.config.llm ? ' in Tamil, Hindi, English or a mix' : '';
  return `<p class="flow"><strong>Talk with Wispr Flow:</strong> click the box, hold your Flow shortcut and speak${languages}, then press Enter.</p>`;
}

function renderChatItem(app, item) {
  if (item.who === 'owner') {
    return `<div class="bubble owner">${item.source === 'speech' ? '<span class="tag">voice</span> ' : ''}${esc(item.text)}</div>`;
  }
  if (item.who === 'note') return `<p class="note">${esc(item.text)}</p>`;
  if (item.who === 'summary') {
    const bill = billOf(app, item.billId);
    const record = bill?.calls[item.callIndex];
    return record ? renderSummary(app, bill, record, item.callIndex) : '';
  }
  return `<div class="bubble bot">${esc(item.line.text)}${glossOf(item.line)}</div>`;
}

// 1 the owner's note, 2 the read-back, 3 the call, 4 the WhatsApp bill, 5 the summary. A new note starts again at 1.
function storyStep(app) {
  const { call, owner } = app;
  if (!['idle', 'ready'].includes(owner.step)) return owner.step === 'confirming' ? 2 : 1;
  if (!call) return 1;
  if (call.summary) return 5;
  return call.state.billSent ? 4 : 3;
}

export function renderSteps(app) {
  const step = storyStep(app);
  return STORY.map((label, i) => {
    const n = i + 1;
    if (n === step) return `<li class="now" aria-current="step">${label}</li>`;
    return `<li${n < step ? ' class="done"' : ''}>${label}</li>`;
  }).join('');
}
