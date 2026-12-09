// The Round 3 parts of the screen, checked in the same run as the scripted demo (scripts/check-demo.mjs puts these
// steps between its own): the numbers, interest, "Mark paid", pausing, the complaint draft, the UPI link, an
// automatic follow-up, and saved data across a reload and a reset.
// Priya's seed promise (15 November) has passed, so the first date move would call her by herself: both buyers with
// a promise are paused before the old date checks, which then still find no call; Priya is resumed afterwards.
import { STEP_MS, waitText, textOf, expectEqual, expectIncludes, billStatusOf, fail } from './check-page.mjs';

const BILL = (name) => `#owner-screen article.bill:has(header strong:text-is("${name}"))`;
const BAD_UPI = 'lakshmi fabrics';
const GOOD_UPI = 'lakshmi.fabrics@okhdfcbank';
const TEXT = {
  numbersStart: ['₹83,000', 'None', '0 of 2'], numbersPaid: ['₹65,000', '66 days'],
  johnInterest: ['Interest (estimate): ₹', 'since 31 October', 'a year'],
  badUpi: 'That is not a UPI ID.', complaint: 'Draft complaint for the MSME ODR portal',
  autoTag: 'Automatic follow-up · the promise of 15 November was missed',
  autoTagRamesh: 'Automatic follow-up · the promise of 30 November was missed',
  paidNote: 'John pay pannittaaru', paidReadBack: 'Metro Retail', paidDone: 'Seri, Metro Retail bill paid-nu mark pannitten.',
  stopReply: 'inime call pannaadheenga', refused: 'Not calling Priya: Priya asked not to be called again.',
  upiLimit: 'One UPI payment is limited to ₹1,00,000.', notSaved: 'This browser keeps no saved data',
};
const DATES = { approved: 'Complaint draft approved 8 Dec 2026', followUp: '9 Dec 2026' };

const callingNotes = (page) => page.locator('#owner-screen .note', { hasText: 'Calling' }).count();
const press = (page, scope, label) => page.locator(`${scope} button`, { hasText: label }).first().click({ timeout: STEP_MS });

async function numbersRow(page) {
  await page.locator('[data-tab="bills"]').click();
  const numbers = await textOf(page, '#owner-screen .numbers');
  TEXT.numbersStart.forEach((part) => expectIncludes(numbers, part, 'the numbers row'));
  return numbers.replace(/\s+/g, ' ');
}

async function interest(page) {
  const john = await textOf(page, `${BILL('John')} .interest`);
  TEXT.johnInterest.forEach((part) => expectIncludes(john, part, 'John\'s bill'));
  expectEqual(await page.locator(`${BILL('Ramesh')} .interest`).count(), 0, 'interest lines on Ramesh\'s 39-day bill');
  return john;
}

async function markJohnPaid(page) {
  await press(page, BILL('John'), 'Mark paid');
  expectEqual(await billStatusOf(page, 'John'), 'Paid', 'John\'s bill');
  expectIncludes(await textOf(page, `${BILL('John')} .flag`), 'Paid 20 Nov 2026', 'John\'s bill');
  expectEqual(await page.locator(`${BILL('John')} .interest`).count(), 0, 'interest lines on a paid bill');
  const numbers = await textOf(page, '#owner-screen .numbers');
  TEXT.numbersPaid.forEach((part) => expectIncludes(numbers, part, 'the numbers row'));
  return numbers.replace(/\s+/g, ' ');
}

async function upi(page) {
  await page.locator('#upi-id').fill(BAD_UPI);
  await press(page, 'form[data-upi]', 'Save');
  await waitText(page, 'form[data-upi] .hint', TEXT.badUpi);
  expectEqual(await page.locator('#buyer-screen .card.wa a.pay').count(), 0, 'Pay now links after a bad UPI ID');
  await page.locator('#upi-id').fill(GOOD_UPI);
  await press(page, 'form[data-upi]', 'Save');
  const href = await page.locator('#buyer-screen .card.wa a.pay').getAttribute('href', { timeout: STEP_MS });
  if (!href?.startsWith('upi://pay?pa=lakshmi.fabrics%40okhdfcbank')) fail(`the Pay now link is "${href}"`);
  expectIncludes(href, 'am=40000.00', 'the Pay now link');
  return href;
}

async function pauseBoth(page) {
  for (const name of ['Priya', 'Ramesh']) {
    await press(page, BILL(name), 'Pause calls');
    expectIncludes(await page.locator(`${BILL(name)} .flag`).allTextContents(), 'Paused', `${name}'s bill`);
    await page.locator(`${BILL(name)} button`, { hasText: 'Resume calls' }).waitFor({ timeout: STEP_MS });
  }
  await page.locator('[data-tab="owner"]').click();
  return '';
}

async function pausedNoCall(page) {
  expectEqual(await callingNotes(page), 1, 'calls started');
  expectEqual(await textOf(page, '#buyer-label'), 'Buyer · Ramesh, Sharma Garments', 'the buyer label');
  expectIncludes(await textOf(page, '#buyer-screen .caller'), 'Call ended', 'the buyer\'s phone');
  return '';
}

async function complaint(page) {
  await page.locator('[data-tab="bills"]').click();
  await press(page, BILL('Ramesh'), 'Complaint draft');
  await waitText(page, `${BILL('Ramesh')} .complaint pre`, TEXT.complaint);
  expectEqual(await textOf(page, `${BILL('Ramesh')} .complaint .filed`), 'Nothing is filed.', 'the complaint panel');
  await press(page, `${BILL('Ramesh')} .complaint`, 'Approve draft');
  await waitText(page, `${BILL('Ramesh')} .flag`, DATES.approved);
  return DATES.approved;
}

// One automatic call, answered with two silences: it ends as "unclear".
async function answerFollowUp(page, buyer, tag) {
  await waitText(page, '#buyer-screen .auto-tag', tag);
  expectEqual(await textOf(page, '#buyer-label'), buyer, 'the buyer label');
  expectIncludes(await textOf(page, '#buyer-screen .caller'), 'On call', 'the buyer\'s phone');
  for (let i = 0; i < 2; i += 1) await press(page, '#buyer-screen .chips', 'Stay silent');
}

// Both buyers due on one day: Priya's older missed promise first, then Ramesh's, each once the call before has ended.
// The next call waits until the owner has heard the voice note. This headless browser's voices never finish a line
// (each waits out the page's 20 s limit), so Sound is off for this step.
async function followUps(page) {
  await page.locator('#sound').click();
  expectEqual(await textOf(page, '#sound'), 'Sound off', 'the Sound button');
  await press(page, BILL('Priya'), 'Resume calls');
  await press(page, BILL('Ramesh'), 'Resume calls');
  await page.locator('#day-next').click();
  expectEqual(await textOf(page, '#demo-date'), DATES.followUp, 'the demo date');
  await answerFollowUp(page, 'Buyer · Priya, Kovai Stores', TEXT.autoTag);
  await answerFollowUp(page, 'Buyer · Ramesh, Sharma Garments', TEXT.autoTagRamesh);
  await waitText(page, '#buyer-screen .caller', 'Call ended');
  await page.locator('[data-tab="bills"]').click();
  expectEqual(await page.locator(`${BILL('Priya')} [data-action="toggle-bill"]`).textContent(), 'Calls (1)', 'Priya\'s bill');
  expectEqual(await page.locator(`${BILL('Ramesh')} [data-action="toggle-bill"]`).textContent(), 'Calls (2)', 'Ramesh\'s bill');
  await page.locator('#sound').click();
  return 'Priya, then Ramesh';
}

async function reloadKeeps(page) {
  await page.reload();
  await waitText(page, '#owner-screen .chat .bubble.bot', 'Vanakkam');
  expectEqual(await textOf(page, '#demo-date'), DATES.followUp, 'the demo date');
  await waitText(page, '#buyer-screen .lock', 'No call yet.'); // nothing is called on load
  await page.locator('[data-tab="bills"]').click();
  const names = await page.locator('#owner-screen article.bill header strong').allTextContents();
  expectEqual(names.join(', '), 'Priya, John, Ramesh', 'the bills');
  expectEqual(await billStatusOf(page, 'John'), 'Paid', 'John\'s bill');
  expectIncludes(await page.locator(`${BILL('Ramesh')} .flag`).allTextContents(), DATES.approved, 'Ramesh\'s bill');
  expectEqual(await page.locator('#upi-id').inputValue(), GOOD_UPI, 'the UPI ID');
  expectEqual(await page.locator('#save-note').isHidden(), true, 'the save note is hidden');
  return '';
}

// The owner's command in Owner chat, read back and confirmed, as in a voice note.
async function chatPaid(page) {
  await page.locator('[data-tab="owner"]').click();
  await page.locator('#owner-screen form[data-form="owner"] input').fill(TEXT.paidNote);
  await page.locator('#owner-screen form[data-form="owner"] input').press('Enter');
  await waitText(page, '#owner-screen .chat .bubble.bot', TEXT.paidReadBack);
  await page.locator('#owner-screen form[data-form="owner"] input').fill('Aamaa');
  await page.locator('#owner-screen form[data-form="owner"] input').press('Enter');
  await waitText(page, '#owner-screen .chat .bubble.bot', TEXT.paidDone);
  expectEqual(await billStatusOf(page, 'John'), 'Paid', 'John\'s bill');
  return TEXT.paidDone;
}

async function stopCalling(page) {
  await press(page, BILL('Priya'), 'Call again');
  await waitText(page, '#buyer-screen .caller', 'On call');
  await press(page, '#buyer-screen .chips', TEXT.stopReply);
  await waitText(page, '#buyer-screen .caller', 'Call ended');
  await page.locator('[data-tab="bills"]').click();
  expectIncludes(await page.locator(`${BILL('Priya')} .flag`).allTextContents(), 'Asked not to call', 'Priya\'s bill');
  expectEqual(await page.locator('#save-note').isHidden(), true, 'the save note after the call was saved');
  await press(page, BILL('Priya'), 'Call again');
  await waitText(page, '#toast', TEXT.refused);
  await page.locator('[data-tab="owner"]').click();
  // Playwright matches a text string without case, and the refusal note says "Not calling": count notes that start so.
  expectEqual(await page.locator('#owner-screen .note', { hasText: /^Calling / }).count(), 1, 'calls started after the reset');
  await page.locator('#toast').waitFor({ state: 'hidden', timeout: STEP_MS });
  return TEXT.refused;
}

// The buyer's view is state in, HTML out, so a bill above the UPI limit is drawn straight from the page's module.
async function upiLimit(page) {
  const html = await page.evaluate(async ([upiId, limitLine]) => {
    const { renderBuyer } = await import('/ui/buyer-view.js');
    const contact = { id: 'ramesh', name: 'Ramesh', business: 'Sharma Garments' };
    const draw = (amount) => renderBuyer({
      today: '2026-11-20', contacts: [contact], settings: { upiId }, listening: null, busy: false, config: { llm: false },
      bills: [{ id: 'b-big', contactId: 'ramesh', amount, billDate: '2026-10-12' }],
      call: { billId: 'b-big', contactId: 'ramesh', callTime: '', turns: [], auto: false,
        state: { language: 'hi', ended: true, billSent: true, promisedDate: '2026-11-30' } },
    });
    return { big: draw(250000), small: draw(40000), limitLine };
  }, [GOOD_UPI, TEXT.upiLimit]);
  expectIncludes(html.big, 'am=250000.00', 'the bill of ₹2,50,000');
  expectIncludes(html.big, TEXT.upiLimit, 'the bill of ₹2,50,000');
  if (html.small.includes(TEXT.upiLimit)) fail('the bill of ₹40,000 has the limit line');
  return TEXT.upiLimit;
}

// Storage that refuses every write: the date still moves, and a quiet line says the change is not saved.
async function saveRefused(page) {
  await page.evaluate(() => {
    window.realSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error('storage full'); };
  });
  await page.locator('#day-next').click();
  expectEqual(await textOf(page, '#demo-date'), '21 Nov 2026', 'the demo date');
  await waitText(page, '#save-note', TEXT.notSaved);
  await page.evaluate(() => { Storage.prototype.setItem = window.realSetItem; });
  return TEXT.notSaved;
}

async function resetCleared(page) {
  await page.reload();
  await waitText(page, '#owner-screen .chat .bubble.bot', 'Vanakkam');
  expectEqual(await textOf(page, '#demo-date'), '20 Nov 2026', 'the demo date');
  await page.locator('[data-tab="bills"]').click();
  const names = await page.locator('#owner-screen article.bill header strong').allTextContents();
  expectEqual(names.join(', '), 'Priya, John', 'the bills');
  expectEqual(await page.locator('#upi-id').inputValue(), '', 'the UPI ID');
  await page.locator('[data-tab="owner"]').click();
  return '';
}

export function round3Steps(page) {
  return {
    beforeDates: [
      ['Bills opens with the numbers: ₹83,000 outstanding, no average yet, 0 of 2 promises kept', () => numbersRow(page)],
      ['John\'s 66-day bill shows the interest estimate; Ramesh\'s 39-day bill shows none', () => interest(page)],
      ['"Mark paid" on John\'s bill makes it Paid, and the numbers change', () => markJohnPaid(page)],
      ['a bad UPI ID is refused; a good one turns Pay now into a upi://pay link for ₹40,000', () => upi(page)],
      ['"Pause calls" on Priya\'s and Ramesh\'s bills marks both Paused', () => pauseBoth(page)],
    ],
    afterWeek: [
      ['with Priya and Ramesh paused, a week later no call has started', () => pausedNoCall(page)],
      ['Ramesh\'s missed promise past the limit makes a complaint draft; it says nothing is filed and can be approved', () => complaint(page)],
      ['"Resume calls" for both, then "Next day": an automatic follow-up to Priya, then one to Ramesh, each with its tag', () => followUps(page)],
      ['a reload keeps the date, the bills and the UPI ID, and starts no call', () => reloadKeeps(page)],
    ],
    afterReset: [
      ['after "Reset demo", a reload also starts from 20 November with the seed bills and no UPI ID', () => resetCleared(page)],
      ['"John pay pannittaaru" in Owner chat, then "Aamaa", marks John\'s bill Paid', () => chatPaid(page)],
      ['Priya says "inime call pannaadheenga": the call ends, Bills says "Asked not to call", and Call again is refused', () => stopCalling(page)],
      ['a WhatsApp bill above ₹1,00,000 keeps its Pay now link and says the UPI limit; one of ₹40,000 does not', () => upiLimit(page)],
      ['when the browser refuses to save, the date still moves and a quiet note says so', () => saveRefused(page)],
    ],
  };
}
