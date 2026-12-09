// The scripted demo in a headless browser, as a judge sees it: the app's own server with no keys, the page at
// 1328 x 741 (the owner's laptop) and at 375 px wide (a phone), every step put into the page's own text boxes.
// It fails on any console error, page error or failed request, prints one line per check, and exits 0 when every
// check passes, 1 when one fails, and 2 when it cannot find playwright-core or Chromium.
// Usage: npm run check. Optional: CHECK_PORT (default 8796, never 8787), PLAYWRIGHT_CORE, CHROME_BIN.
import { spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { OWNER_SCRIPT } from '../src/lines.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DEFAULT_PORT = 8796;
const RESERVED_PORT = 8787; // the app's own port: the owner's npm start and the judges' docker compose up
const PORT_RANGE = { min: 1024, max: 65535 };
const SERVER_START_MS = 10_000;
const STEP_MS = 5_000;
const EXIT = { pass: 0, fail: 1, setup: 2 };
// The two tools this check borrows; nothing is installed. These are where they are on the owner's Mac.
const DEFAULT_PLAYWRIGHT = path.join(os.homedir(), '.npm/_npx/a80a913f4f8f2557/node_modules/playwright-core/index.mjs');
const DEFAULT_CHROME = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1194/chrome-mac/headless_shell');
// Wispr Flow puts a whole note in the box at once, so the wide run sends the note that way (it counts as heard and
// gets the amount choice); the narrow run types it key by key (a typed amount gets no amount choice).
const VIEWPORTS = [
  { name: '1328x741', size: { width: 1328, height: 741 }, note: 'dictated', fits: true },
  { name: '375px', size: { width: 375, height: 812 }, note: 'typed', fits: false },
];
const SEL = {
  ownerBox: 'form[data-form="owner"] input', buyerBox: 'form[data-form="buyer"] input', chat: '#owner-screen .chat',
  bot: '#owner-screen .chat .bubble.bot', buyer: '#buyer-screen', agentTurn: '#buyer-screen .turn.agent', stepNow: '#steps li.now',
};
const TEXT = {
  amountChoice: 'Forty thousand-aa, fourteen thousand-aa?', calling: 'Seri, Ramesh-ku call pannren.',
  readBack: 'Sharma Garments, ₹40,000, October 12 bill. Ramesh-ku Hindi-la call pannattuma?',
  voiceNote: 'Ramesh sir November 30-kulla pay pannidrennu sonnaru.', busyCall: 'Finish the current call first.',
};
const DATES = { start: '20 Nov 2026', december: '1 Dec 2026', weekLater: '8 Dec 2026' };
const DAYS_TO_DECEMBER = 11; // 20 November to 1 December, the day after Ramesh's promised 30 November
const HALF_NOTE = 'Ramesh-ku innum';
const HALF_REPLY = '30 tareekh';

const say = (line) => process.stdout.write(`${line}\n`);
const firstLine = (message) => String(message).split('\n')[0];

// --- Setup ---------------------------------------------------------------------------------------

function checkPort() {
  const port = Number(process.env.CHECK_PORT || DEFAULT_PORT);
  if (Number.isInteger(port) && port >= PORT_RANGE.min && port <= PORT_RANGE.max && port !== RESERVED_PORT) return port;
  say(`CHECK_PORT must be a whole number from ${PORT_RANGE.min} to ${PORT_RANGE.max}, and not ${RESERVED_PORT}.`);
  return null;
}

function findTools() {
  const pw = process.env.PLAYWRIGHT_CORE || DEFAULT_PLAYWRIGHT;
  const pwFile = existsSync(pw) && statSync(pw).isDirectory() ? path.join(pw, 'index.mjs') : pw;
  const chrome = process.env.CHROME_BIN || DEFAULT_CHROME;
  const missing = [existsSync(pwFile) ? null : `playwright-core not found at ${pwFile}`, existsSync(chrome) ? null : `Chromium not found at ${chrome}`]
    .filter(Boolean);
  return { pwFile, chrome, missing };
}

function explainTools(missing) {
  missing.forEach((line) => say(line));
  say('Set PLAYWRIGHT_CORE to playwright-core (its folder or its index.mjs) and CHROME_BIN to a Chromium or');
  say('headless_shell program, then run the check again, for example:');
  say('  PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core CHROME_BIN=/path/to/headless_shell npm run check');
}

// The server runs with every key empty, so a developer's own .env never turns the AI path on.
function startServer(port) {
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', OPENAI_API_KEY: '', WISPR_API_KEY: '', ELEVENLABS_API_KEY: '' };
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`the server did not start within ${SERVER_START_MS / 1000} s`));
    }, SERVER_START_MS);
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.stdout.on('data', (chunk) => {
      if (!String(chunk).includes('KaasuPesu prototype')) return;
      clearTimeout(timer);
      resolve(child);
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`the server stopped (code ${code}) on port ${port}: ${firstLine(stderr)}`));
    });
  });
}

// --- Running checks ------------------------------------------------------------------------------

async function check(view, label, fn) {
  try {
    const detail = await fn();
    say(`PASS  ${view}  ${label}${detail ? ` (${detail})` : ''}`);
    return true;
  } catch (err) {
    say(`FAIL  ${view}  ${label}: ${firstLine(err.message)}`);
    return false;
  }
}

// Steps run in order; once one fails, the rest of that run are skipped, since each builds on the one before.
async function runSteps(view, steps) {
  const outcomes = [];
  for (const [label, fn] of steps) {
    const skip = outcomes.includes(false);
    if (skip) say(`SKIP  ${view}  ${label} (an earlier step failed)`);
    outcomes.push(skip ? false : await check(view, label, fn));
  }
  return outcomes;
}

function watchErrors(page) {
  const errors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
  page.on('pageerror', (err) => errors.push(`page error: ${firstLine(err.message)}`));
  page.on('requestfailed', (req) => errors.push(`failed request: ${req.url()} ${req.failure()?.errorText ?? ''}`));
  page.on('response', (res) => { if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`); });
  return errors;
}

// --- Page helpers --------------------------------------------------------------------------------

const waitText = (page, selector, text) => page.locator(selector, { hasText: text }).first().waitFor({ timeout: STEP_MS });
const textOf = async (page, selector) => (await page.locator(selector).first().textContent({ timeout: STEP_MS }))?.trim() ?? '';
const focusedForm = (page) => page.evaluate(() => document.activeElement?.closest?.('form')?.dataset.form ?? null);

async function typeInto(page, selector, text) {
  const box = page.locator(selector);
  await box.click({ timeout: STEP_MS });
  await box.pressSequentially(text);
}

async function typeAndSend(page, selector, text) {
  await typeInto(page, selector, text);
  await page.locator(selector).press('Enter');
}

const fail = (message) => { throw new Error(message); };
const expectEqual = (actual, expected, what) => actual === expected || fail(`${what}: expected "${expected}", found "${actual}"`);
const expectIncludes = (actual, part, what) => String(actual).includes(part) || fail(`${what}: "${part}" not in "${actual}"`);

async function billStatusOf(page, name) {
  await page.locator('[data-tab="bills"]').click();
  return textOf(page, `#owner-screen article.bill:has(header strong:text-is("${name}")) .status`);
}

// --- The scripted demo ---------------------------------------------------------------------------

async function opens(page) {
  await waitText(page, SEL.bot, 'Vanakkam');
  expectEqual(await page.locator(`${SEL.chat} > *`).count(), 1, 'items in Owner chat');
  expectIncludes(await textOf(page, '#mode'), 'OpenAI key not set', 'the mode line');
  expectEqual(await textOf(page, '#demo-date'), DATES.start, 'the demo date');
  return `greeting only, ${DATES.start}`;
}

async function sendNote(page, mode) {
  if (mode === 'typed') {
    await typeAndSend(page, SEL.ownerBox, OWNER_SCRIPT);
    await waitText(page, SEL.bot, TEXT.readBack);
    expectEqual(await page.locator(SEL.bot, { hasText: TEXT.amountChoice }).count(), 0, 'amount choices for a typed amount');
    return 'typed key by key';
  }
  await page.locator(SEL.ownerBox).click({ timeout: STEP_MS });
  await page.keyboard.insertText(OWNER_SCRIPT); // one insert, as Wispr Flow puts its text in the box; it sends itself
  await waitText(page, SEL.bot, TEXT.amountChoice);
  expectEqual(await textOf(page, '#owner-screen .bubble.owner .tag'), 'voice', 'the tag on the heard note');
  await typeAndSend(page, SEL.ownerBox, 'forty');
  return 'tagged voice, answered "forty"';
}

async function readBack(page) {
  await waitText(page, SEL.bot, TEXT.readBack);
  expectEqual(await textOf(page, SEL.stepNow), 'KaasuPesu reads it back', 'the story step');
  return '';
}

async function confirmCall(page) {
  await typeAndSend(page, SEL.ownerBox, 'Aamaa');
  await waitText(page, SEL.bot, TEXT.calling);
  await waitText(page, `${SEL.buyer} .caller`, 'On call');
  expectIncludes(await textOf(page, `${SEL.buyer} .caller`), 'Hindi', 'the caller header');
  await waitText(page, SEL.agentTurn, 'नमस्ते Ramesh ji');
  expectEqual(await textOf(page, '#buyer-label'), 'Buyer · Ramesh, Sharma Garments', 'the buyer label');
  expectEqual(await focusedForm(page), 'buyer', 'the form with the cursor');
  return '';
}

async function dateHeldDuringCall(page) {
  await page.locator('#day-next').click();
  await waitText(page, '#toast', TEXT.busyCall);
  expectEqual(await textOf(page, '#demo-date'), DATES.start, 'the demo date during a call');
  await page.locator('#toast').waitFor({ state: 'hidden', timeout: STEP_MS }); // so it covers no text box later
  return '';
}

async function buyerDraftKept(page) {
  await typeInto(page, SEL.buyerBox, HALF_REPLY);
  await page.locator('[data-tab="bills"]').click(); // each tab press renders both phones again
  await page.locator('[data-tab="owner"]').click();
  expectEqual(await page.locator(SEL.buyerBox).inputValue(), HALF_REPLY, 'the buyer\'s box after two renders');
  await page.locator(SEL.buyerBox).fill('');
  return `"${HALF_REPLY}" kept`;
}

async function promise(page) {
  await typeAndSend(page, SEL.buyerBox, '30 tareekh tak kar denge');
  await waitText(page, SEL.agentTurn, 'So, 30 November.');
  await waitText(page, SEL.agentTurn, 'Shall I send the bill and payment link on WhatsApp?');
  return '';
}

async function sendBill(page) {
  await typeAndSend(page, SEL.buyerBox, 'haan, bhej do');
  await waitText(page, `${SEL.buyer} .card.wa`, 'Simulated WhatsApp message to Ramesh. Nothing is sent.');
  expectIncludes(await textOf(page, `${SEL.buyer} .card.wa`), '₹40,000', 'the WhatsApp bill');
  await page.locator('#wa-notice.show').waitFor({ state: 'visible', timeout: STEP_MS });
  const notice = await textOf(page, '#wa-notice');
  ['WhatsApp · now', 'Lakshmi Fabrics', '₹40,000', '30 November'].forEach((part) => expectIncludes(notice, part, 'the notification'));
  return '';
}

async function summary(page) {
  await waitText(page, `${SEL.chat} .card.summary`, 'Ramesh · call summary');
  const moment = await textOf(page, `${SEL.chat} .card.summary [data-action="play-moment"]`);
  if (!/^Promise at 0:\d\d$/.test(moment)) throw new Error(`the key moment reads "${moment}"`);
  await waitText(page, SEL.bot, TEXT.voiceNote);
  expectEqual(await textOf(page, SEL.stepNow), 'The owner gets the summary', 'the story step');
  return moment;
}

async function billsPromised(page) {
  expectEqual(await billStatusOf(page, 'Ramesh'), 'Promised', 'Ramesh\'s bill');
  await page.locator('[data-tab="owner"]').click();
  return '';
}

// The demo controls must not sit under the Theme button, and on the wide layout they must be in the window.
async function layout(page, view) {
  const m = await page.evaluate(() => {
    const doc = document.documentElement;
    const box = (sel) => document.querySelector(sel)?.getBoundingClientRect() ?? null;
    const meets = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const controls = ['#day-next', '#week-next', '#demo-reset'].map(box);
    const theme = box('#theme');
    return {
      sw: doc.scrollWidth, cw: doc.clientWidth, sh: doc.scrollHeight, ch: doc.clientHeight,
      phone: Math.round(box('.device').height), zoom: doc.style.zoom,
      missing: controls.some((c) => !c), underTheme: controls.some((c) => c && theme && meets(c, theme)),
      outside: controls.some((c) => c && (c.bottom > window.innerHeight || c.right > window.innerWidth)),
    };
  });
  if (m.sw > m.cw) throw new Error(`the page scrolls sideways (${m.sw} > ${m.cw})`);
  if (view.fits && m.sh > m.ch) throw new Error(`the page scrolls down (${m.sh} > ${m.ch})`);
  if (m.missing || m.underTheme) throw new Error('a demo date control is missing or under the Theme button');
  if (view.fits && m.outside) throw new Error('a demo date control is outside the window');
  return `phone ${m.phone} px tall, zoom ${m.zoom || 1}`;
}

// --- After the demo: the date, the kept text and the reset ---------------------------------------

async function ownerDraftKept(page) {
  await typeInto(page, SEL.ownerBox, HALF_NOTE);
  await page.locator('#sound').click(); // each press renders the page again
  await page.locator('#sound').click();
  expectEqual(await page.locator(SEL.ownerBox).inputValue(), HALF_NOTE, 'the owner\'s box after two renders');
  return `"${HALF_NOTE}" kept`;
}

async function nextDays(page) {
  for (let day = 0; day < DAYS_TO_DECEMBER; day += 1) await page.locator('#day-next').click();
  expectEqual(await textOf(page, '#demo-date'), DATES.december, 'the demo date');
  expectEqual(await page.locator('#owner-screen .note', { hasText: 'Calling' }).count(), 1, 'calls started');
  expectIncludes(await textOf(page, `${SEL.buyer} .caller`), 'Call ended', 'the buyer\'s phone');
  expectEqual(await billStatusOf(page, 'Ramesh'), 'Missed', 'Ramesh\'s bill');
  return DATES.december;
}

async function draftAfterMoves(page) {
  await page.locator('[data-tab="owner"]').click();
  expectEqual(await page.locator(SEL.ownerBox).inputValue(), HALF_NOTE, 'the owner\'s box');
  return '';
}

async function weekLater(page) {
  await page.locator('#week-next').click();
  expectEqual(await textOf(page, '#demo-date'), DATES.weekLater, 'the demo date');
  return DATES.weekLater;
}

async function resetBack(page) {
  await page.locator('[data-tab="bills"]').click(); // reset from Bills, to see it come back to Owner chat
  await page.locator('#demo-reset').click();
  expectEqual(await textOf(page, '#demo-date'), DATES.start, 'the demo date');
  expectEqual(await page.locator('[data-tab="owner"]').getAttribute('aria-selected'), 'true', 'the Owner chat tab');
  expectEqual(await page.locator(`${SEL.chat} > *`).count(), 1, 'items in Owner chat');
  await waitText(page, SEL.bot, 'Vanakkam');
  expectEqual(await page.locator(SEL.ownerBox).inputValue(), '', 'the owner\'s box');
  await waitText(page, `${SEL.buyer} .lock`, 'No call yet.');
  expectIncludes(await textOf(page, `${SEL.buyer} .lock-date`), '20 November', 'the lock screen');
  expectEqual(await textOf(page, SEL.stepNow), 'The owner speaks a note', 'the story step');
  expectEqual(await page.locator('#wa-notice.show').count(), 0, 'WhatsApp notifications shown');
  await page.locator('[data-tab="bills"]').click();
  const names = await page.locator('#owner-screen article.bill header strong').allTextContents();
  expectEqual(names.join(', '), 'Priya, John', 'the bills');
  expectEqual(await billStatusOf(page, 'Priya'), 'Missed', 'Priya\'s bill');
  expectEqual(await billStatusOf(page, 'John'), 'Past 45 days', 'John\'s bill');
  await page.locator('[data-tab="owner"]').click();
  return '';
}

async function demoAgain(page) {
  await page.locator('[data-action="owner-say"]', { hasText: 'Say the script' }).click();
  await waitText(page, SEL.bot, TEXT.readBack);
  return '';
}

function dateSteps(page) {
  return [
    ['a half-typed note in the owner\'s box survives a render', () => ownerDraftKept(page)],
    ['"Next day" eleven times takes the date to 1 December: Ramesh\'s bill reads Missed, and no call starts', () => nextDays(page)],
    ['the half-typed note is still there after the date moves and Bills is shown', () => draftAfterMoves(page)],
    ['"+1 week" moves the date seven days', () => weekLater(page)],
    ['"Reset demo" brings back 20 November, the two seed bills and an Owner chat with only the greeting', () => resetBack(page)],
    ['after the reset, "Say the script" reaches the read-back again', () => demoAgain(page)],
  ];
}

function demoSteps(page, view) {
  return [
    ['the page opens with the greeting, and the mode line ends "OpenAI key not set"', () => opens(page)],
    [view.note === 'dictated' ? 'a note put in the box in one go is heard and gets the amount choice' : 'a typed note goes straight to the read-back', () => sendNote(page, view.note)],
    ['the read-back names Sharma Garments, ₹40,000, October 12 and a Hindi call to Ramesh', () => readBack(page)],
    ['"Aamaa" opens the Hindi call to Ramesh, with the cursor in the buyer\'s box', () => confirmCall(page)],
    ['"Next day" during a call leaves the date and says "Finish the current call first."', () => dateHeldDuringCall(page)],
    ['a half-typed reply in the buyer\'s box survives a render', () => buyerDraftKept(page)],
    ['"30 tareekh tak kar denge" gets "So, 30 November" and the bill offer', () => promise(page)],
    ['a yes sends the simulated WhatsApp bill, and its notification drops in', () => sendBill(page)],
    ['Owner chat gets the summary with "Promise at 0:" and the Tanglish voice note', () => summary(page)],
    ['Bills shows Ramesh\'s bill as Promised', () => billsPromised(page)],
    [view.fits ? 'the page fits the window with no scroll' : 'the page does not scroll sideways', () => layout(page, view)],
  ];
}

// --- Main ----------------------------------------------------------------------------------------

// A new browser context for each size: empty storage, as on a judge's first visit.
async function runView(browser, view, port) {
  const context = await browser.newContext({ viewport: view.size });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  const outcomes = await runSteps(view.name, [...demoSteps(page, view), ...dateSteps(page)]);
  const clean = await check(view.name, 'zero console errors, page errors and failed requests', () => {
    if (errors.length) throw new Error(errors.join(' | '));
    return '';
  });
  await context.close();
  return [...outcomes, clean];
}

async function main() {
  const port = checkPort();
  const tools = findTools();
  if (!port) return EXIT.setup;
  if (tools.missing.length) {
    explainTools(tools.missing);
    return EXIT.setup;
  }
  const { chromium } = await import(pathToFileURL(tools.pwFile).href);
  const server = await startServer(port);
  let browser = null;
  try {
    browser = await chromium.launch({ executablePath: tools.chrome });
    const outcomes = [];
    for (const view of VIEWPORTS) outcomes.push(...await runView(browser, view, port));
    const passed = outcomes.filter(Boolean).length;
    say(`${passed} of ${outcomes.length} checks passed`);
    return passed === outcomes.length ? EXIT.pass : EXIT.fail;
  } finally {
    await browser?.close();
    server.kill();
  }
}

main().then(
  (code) => process.exit(code),
  (err) => {
    say(`FAIL  the check could not run: ${firstLine(err.message)}`);
    process.exit(EXIT.fail);
  },
);
