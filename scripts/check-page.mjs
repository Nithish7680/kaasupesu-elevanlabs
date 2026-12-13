// Page helpers for the browser checks (scripts/check-demo.mjs and scripts/check-round3.mjs): wait for text, read
// text, type into a box, and the assertions that name what was expected.
export const STEP_MS = 5_000;

export const waitText = (page, selector, text) => page.locator(selector, { hasText: text }).first().waitFor({ timeout: STEP_MS });
export const textOf = async (page, selector) => (await page.locator(selector).first().textContent({ timeout: STEP_MS }))?.trim() ?? '';
export const focusedForm = (page) => page.evaluate(() => document.activeElement?.closest?.('form')?.dataset.form ?? null);

export async function typeInto(page, selector, text) {
  const box = page.locator(selector);
  await box.click({ timeout: STEP_MS });
  await box.pressSequentially(text);
}

export async function typeAndSend(page, selector, text) {
  await typeInto(page, selector, text);
  await page.locator(selector).press('Enter');
}

export const fail = (message) => { throw new Error(message); };
export const expectEqual = (actual, expected, what) => actual === expected || fail(`${what}: expected "${expected}", found "${actual}"`);
export const expectIncludes = (actual, part, what) => String(actual).includes(part) || fail(`${what}: "${part}" not in "${actual}"`);

// The owner's screens sit in the menu at the top left: open it when the screen's button is hidden, then pick the screen.
export async function openTab(page, name) {
  const tab = page.locator(`[data-tab="${name}"]`);
  if (!(await tab.isVisible())) await page.locator('#nav-toggle').click({ timeout: STEP_MS });
  await tab.click({ timeout: STEP_MS });
}

export async function billStatusOf(page, name) {
  await openTab(page, 'bills');
  return textOf(page, `#owner-screen article.bill:has(header strong:text-is("${name}")) .status`);
}
