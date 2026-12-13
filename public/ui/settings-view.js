// The owner's phone, Settings tab, one iOS card for each part: which AI parts are on, the owner's own yearly
// borrowing rate for the ROI meter on Bills, the owner's UPI ID for the Pay now link in the WhatsApp bill, and the
// sample bills for the demo. State in, HTML out. Nothing is filled in for the owner.
import { esc } from '/ui/parts.js';
import { hasSampleData, SAMPLE_BILL_IDS } from '/src/sample.js';

export function renderSettings(app) {
  return `<div class="list">${renderStatus(app)}${renderRateSetting(app)}${renderUpiSetting(app)}${renderSampleData(app)}</div>`;
}

// Which AI parts are on. Each key turns on its own part; without it the browser or the built-in rules take its place.
function renderStatus(app) {
  const { stt, tts, llm } = app.config;
  const keyNote = llm ? '' : ' · OpenAI key not set'; // so a judge running without keys sees why it's the rules
  return `<section class="ios-card settings-card" aria-label="Status">
    <h3>Status</h3>
    <p id="mode">${stt === 'elevenlabs' ? 'ElevenLabs' : stt ? 'Wispr' : 'browser'} listening · ${tts ? 'ElevenLabs' : 'browser'} voice · ${llm ? 'GPT' : 'rules'} reading${keyNote}</p>
    <p class="muted small">Prototype: the calls and the WhatsApp messages are simulated.</p>
  </section>`;
}

// The owner's own yearly borrowing rate: the ROI meter works out the interest saved at it. Never filled in for the owner.
function renderRateSetting(app) {
  const note = app.rateNote ? `<p class="${app.rateNote.ok ? 'muted small' : 'hint'}" role="status">${esc(app.rateNote.text)}</p>` : '';
  const value = app.rateNote?.ok === false ? app.rateNote.typed : (app.settings.borrowRatePercent ?? '');
  return `<form class="upi ios-card" data-rate>
    <label for="borrow-rate">Your own borrowing rate, a year (%), for the ROI meter</label>
    <div class="row">
      <input id="borrow-rate" name="rate" value="${esc(value)}" placeholder="for example 18" inputmode="decimal" autocomplete="off" spellcheck="false">
      <button type="submit">Save</button>
    </div>
    ${note}
  </form>`;
}

// The owner's own UPI ID turns the WhatsApp bill's "Pay now (UPI)" into a real upi://pay link.
function renderUpiSetting(app) {
  const note = app.upiNote ? `<p class="${app.upiNote.ok ? 'muted small' : 'hint'}" role="status">${esc(app.upiNote.text)}</p>` : '';
  const value = app.upiNote?.ok === false ? app.upiNote.typed : app.settings.upiId; // a refused ID stays to be fixed
  return `<form class="upi ios-card" data-upi>
    <label for="upi-id">Your UPI ID, for the Pay now link in the WhatsApp bill</label>
    <div class="row">
      <input id="upi-id" name="upi" value="${esc(value)}" placeholder="name@bank" autocomplete="off" spellcheck="false">
      <button type="submit">Save</button>
    </div>
    ${note}
  </form>`;
}

// Sample buyers for the demo, one press away. "Reset demo" removes them, and the seed stays as it is.
function renderSampleData(app) {
  const loaded = hasSampleData(app);
  return `<section class="ios-card settings-card sample-data" aria-label="Demo data">
    <h3>Demo data</h3>
    <p class="muted small">Adds ${SAMPLE_BILL_IDS.length} sample buyers, with bills in every group on Bills. "Reset demo" removes them.</p>
    <div class="row"><button type="button" data-action="load-sample"${loaded ? ' disabled' : ''}>${loaded ? 'Sample bills loaded' : 'Load sample bills'}</button></div>
  </section>`;
}
