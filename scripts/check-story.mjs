// Browser check of the story pop-up: hidden at "/", shown by "The story" and by opening "/#story", hidden again by
// "Start the demo", the numbers note opens, it fits a 375 px phone, and the page shows no console or page errors.
// Usage: node scripts/check-story.mjs. Optional: STORY_PORT (default 8797), PLAYWRIGHT_CORE, CHROME_BIN, STORY_SHOT
// (a PNG path for a screenshot of the pop-up). Needs no keys: it starts server.js with the keys empty.
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.STORY_PORT || 8797);
const BASE = `http://localhost:${PORT}`;
const PW = process.env.PLAYWRIGHT_CORE
  || '/Users/nithishjyoshnavi/.npm/_npx/a80a913f4f8f2557/node_modules/playwright-core/index.mjs';
const CHROME = process.env.CHROME_BIN
  || `${os.homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1194/chrome-mac/headless_shell`;
const WAIT_MS = 5_000;

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail });

async function startServer() {
  const env = { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', OPENAI_API_KEY: '', ELEVENLABS_API_KEY: '', WISPR_API_KEY: '' };
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(BASE)).ok) return child;
    } catch { /* not up yet */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  child.kill();
  throw new Error(`server.js did not answer on ${BASE}`);
}

async function run(browser) {
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1328, height: 741 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const pop = page.locator('#story');

  await page.goto(BASE, { waitUntil: 'networkidle' });
  check('at "/" the story pop-up is hidden', !(await pop.isVisible()));

  await page.getByRole('link', { name: 'The story' }).click();
  check('"The story" shows the pop-up', await pop.isVisible());
  const text = (await pop.textContent()) ?? '';
  for (const part of ['Take Tiruppur, our first cluster', '₹44,700 crore', 'between ₹27,000 and ₹30,000 crore', 'So many owners do not make the call.']) {
    check(`the pop-up says "${part}"`, text.includes(part));
  }

  await page.locator('#story summary').click();
  check('"Why we chose these numbers" opens and shows ₹42,500 crore', await page.getByText('about ₹42,500 crore').isVisible());

  await page.getByRole('link', { name: 'Start the demo' }).click();
  check('"Start the demo" hides the pop-up', !(await pop.isVisible()));
  check('the owner chat is there after the pop-up closes', await page.locator('#owner-screen').isVisible());

  await page.goto(`${BASE}/#story`, { waitUntil: 'networkidle' });
  check('opening "/#story" shows the pop-up at once', await pop.isVisible());
  if (process.env.STORY_SHOT) await page.screenshot({ path: process.env.STORY_SHOT });

  await page.setViewportSize({ width: 375, height: 812 });
  const fits = await page.evaluate(() => {
    const card = document.querySelector('.story-card').getBoundingClientRect();
    return card.left >= 0 && card.right <= window.innerWidth && document.documentElement.scrollWidth <= window.innerWidth;
  });
  check('at 375 px the pop-up fits, with no sideways scroll', fits);

  check('zero console errors and page errors', errors.length === 0, errors.join(' | '));
}

const { chromium } = await import(PW);
const server = await startServer();
const browser = await chromium.launch({ executablePath: CHROME });
try {
  await run(browser);
} finally {
  await browser.close();
  server.kill();
}
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? ` (${r.detail})` : ''}`);
const passed = results.filter((r) => r.ok).length;
console.log(`${passed} of ${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
