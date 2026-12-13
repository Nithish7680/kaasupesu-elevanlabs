// The Round 3 parts of the screen, checked in the same run as the scripted demo (scripts/check-demo.mjs puts these
// steps between its own): the numbers, interest, "Mark paid", pausing, the complaint draft, the UPI link, an
// automatic follow-up, and saved data across a reload and a reset.
// Priya's seed promise (15 November) has passed, so the first date move would call her by herself: both buyers with
// a promise are paused before the old date checks, which then still find no call; Priya is resumed afterwards.
import { STEP_MS, waitText, textOf, expectEqual, expectIncludes, billStatusOf, fail, openTab } from './check-page.mjs';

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
  badRate: 'That is not a rate.', badInvoice: 'That is not an invoice number.',
  roiStart: ['₹18,000', '7 days sooner', 'Set your rate in Settings'], roiRate: ['Interest saved at 18%', '₹62'],
};
const DATES = { approved: 'Complaint draft approved 8 Dec 2026', followUp: '9 Dec 2026' };

const callingNotes = (page) => page.locator('#owner-screen .note', { hasText: 'Calling' }).count();
const press = (page, scope, label) => page.locator(`${scope} button`, { hasText: label }).first().click({ timeout: STEP_MS });


// After the scripted demo, the Audit tab has one row for Ramesh's call: high, with the owner's note, the transcript
// and the saved fields folded under it, and nothing wider than the screen.
async function auditTab(page) {
  await openTab(page, 'audit');
  expectEqual(await page.locator('#owner-screen .audit-row').count(), 1, 'audit rows');
  const row = await textOf(page, '#owner-screen .audit-row');
  ['Ramesh, Sharma Garments', 'High', 'Promised.', 'Promised to pay by 30 November.', 'Hindi'].forEach((part) => expectIncludes(row, part, 'the audit row'));
  await press(page, '#owner-screen .audit-row', 'Transcript and data');
  const details = await textOf(page, '#owner-screen .audit-details');
  ['Why high', 'Clear on the first ask', 'Sharma Garments kitta', 'typed', '30 tareekh tak kar denge', 'promisedDate', '2026-11-30', 'ownerNote']
    .forEach((part) => expectIncludes(details, part, 'the audit details'));
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expectEqual(wide, false, 'a sideways scroll with the audit details open');
  return row.replace(/\s+/g, ' ');
}

async function numbersRow(page) {
  await openTab(page, 'bills');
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

// John's bill was paid on day 66, 7 days before the 73-day average: 18,000 x 18% x 7/365 = ₹62.
// The rate box is on the Settings tab, not on Bills.
async function roiMeter(page) {
  const roi = '#owner-screen .numbers.roi';
  const start = (await textOf(page, roi)).replace(/\s+/g, ' ');
  TEXT.roiStart.forEach((part) => expectIncludes(start, part, 'the ROI meter'));
  expectEqual(await page.locator('#owner-screen form[data-rate], #owner-screen form[data-upi]').count(), 0, 'setting boxes on Bills');
  await openTab(page, 'settings');
  await page.locator('#borrow-rate').fill('abc');
  await press(page, 'form[data-rate]', 'Save');
  await waitText(page, 'form[data-rate] .hint', TEXT.badRate);
  await page.locator('#borrow-rate').fill('18');
  await press(page, 'form[data-rate]', 'Save');
  await openTab(page, 'bills');
  await waitText(page, roi, TEXT.roiRate[0]);
  const saved = (await textOf(page, roi)).replace(/\s+/g, ' ');
  expectIncludes(saved, TEXT.roiRate[1], 'the ROI meter');
  return saved;
}

// The bill page shows the seed invoice number; a bad number is refused and stays in the box; a good one replaces it.
// The bill page opens as a sheet over the list and closes with its Close button.
async function invoiceNumber(page) {
  const SHEET = '#owner-screen .sheet';
  await press(page, BILL('Priya'), 'Bill page');
  await waitText(page, `${SHEET} .billpage`, 'LF-2026/118');
  await page.locator('#invoice-b-priya').fill('<b>1</b>');
  await press(page, `${SHEET} form[data-invoice]`, 'Save');
  await waitText(page, `${SHEET} form[data-invoice] .hint`, TEXT.badInvoice);
  expectEqual(await page.locator('#invoice-b-priya').inputValue(), '<b>1</b>', 'the invoice box after a refusal');
  await page.locator('#invoice-b-priya').fill('LF-2026/200');
  await press(page, `${SHEET} form[data-invoice]`, 'Save');
  await waitText(page, `${BILL('Priya')} .meta`, 'invoice LF-2026/200');
  await press(page, SHEET, 'Close');
  expectEqual(await page.locator(SHEET).count(), 0, 'open bill sheets after Close');
  return 'LF-2026/200';
}

// The UPI box is on the Settings tab. The step ends on Bills, where the next step presses bill buttons.
async function upi(page) {
  await openTab(page, 'settings');
  await page.locator('#upi-id').fill(BAD_UPI);
  await press(page, 'form[data-upi]', 'Save');
  await waitText(page, 'form[data-upi] .hint', TEXT.badUpi);
  expectEqual(await page.locator('#buyer-screen .card.wa a.pay').count(), 0, 'Pay now links after a bad UPI ID');
  await page.locator('#upi-id').fill(GOOD_UPI);
  await press(page, 'form[data-upi]', 'Save');
  const href = await page.locator('#buyer-screen .card.wa a.pay').getAttribute('href', { timeout: STEP_MS });
  if (!href?.startsWith('upi://pay?pa=lakshmi.fabrics%40okhdfcbank')) fail(`the Pay now link is "${href}"`);
  expectIncludes(href, 'am=40000.00', 'the Pay now link');
  await openTab(page, 'bills');
  return href;
}

async function pauseBoth(page) {
  for (const name of ['Priya', 'Ramesh']) {
    await press(page, BILL(name), 'Pause calls');
    expectIncludes(await page.locator(`${BILL(name)} .flag`).allTextContents(), 'Paused', `${name}'s bill`);
    await page.locator(`${BILL(name)} button`, { hasText: 'Resume calls' }).waitFor({ timeout: STEP_MS });
  }
  await openTab(page, 'owner');
  return '';
}

async function pausedNoCall(page) {
  expectEqual(await callingNotes(page), 1, 'calls started');
  expectEqual(await textOf(page, '#buyer-label'), 'Buyer · Ramesh, Sharma Garments', 'the buyer label');
  expectIncludes(await textOf(page, '#buyer-screen .caller'), 'Call ended', 'the buyer\'s phone');
  return '';
}

async function complaint(page) {
  await openTab(page, 'bills');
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
  await openTab(page, 'bills');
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
  await openTab(page, 'bills');
  const names = await page.locator('#owner-screen article.bill header strong').allTextContents();
  expectEqual(names.join(', '), 'Priya, Ramesh, John', 'the bills'); // John is paid, so his bill sits in the Paid group
  expectEqual(await billStatusOf(page, 'John'), 'Paid', 'John\'s bill');
  expectIncludes(await page.locator(`${BILL('Ramesh')} .flag`).allTextContents(), DATES.approved, 'Ramesh\'s bill');
  expectIncludes(await textOf(page, `${BILL('Priya')} .meta`), 'invoice LF-2026/200', 'Priya\'s bill');
  await openTab(page, 'settings');
  expectEqual(await page.locator('#upi-id').inputValue(), GOOD_UPI, 'the UPI ID');
  expectEqual(await page.locator('#borrow-rate').inputValue(), '18', 'the borrowing rate');
  await openTab(page, 'bills');
  expectEqual(await page.locator('#save-note').isHidden(), true, 'the save note is hidden');
  return '';
}

// The owner's command in Owner chat, read back and confirmed, as in a voice note.
async function chatPaid(page) {
  await openTab(page, 'owner');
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
  await openTab(page, 'bills');
  expectIncludes(await page.locator(`${BILL('Priya')} .flag`).allTextContents(), 'Asked not to call', 'Priya\'s bill');
  expectEqual(await page.locator('#save-note').isHidden(), true, 'the save note after the call was saved');
  await press(page, BILL('Priya'), 'Call again');
  await waitText(page, '#toast', TEXT.refused);
  await openTab(page, 'owner');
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
  await openTab(page, 'bills');
  const names = await page.locator('#owner-screen article.bill header strong').allTextContents();
  expectEqual(names.join(', '), 'Priya, John', 'the bills');
  await openTab(page, 'settings');
  expectEqual(await page.locator('#upi-id').inputValue(), '', 'the UPI ID');
  expectEqual(await page.locator('#borrow-rate').inputValue(), '', 'the borrowing rate');
  await openTab(page, 'owner');
  return '';
}

// After the reset, the seed's two bills are both unpaid. The filter row shows each group with its count; "Paid"
// shows no bill, and "All" shows both again.
async function billFilters(page) {
  await openTab(page, 'bills');
  const chips = (await page.locator('#owner-screen .filters .chip').allTextContents()).join(' | ');
  expectEqual(chips, 'All2 | Active calls0 | Unpaid2 | Call back0 | Paused0 | Paid0', 'the filter row');
  await page.locator('#owner-screen .filters .chip[data-value="paid"]').click();
  await waitText(page, '#owner-screen .list', 'No bills here.');
  expectEqual(await page.locator('#owner-screen article.bill').count(), 0, 'bills shown under Paid');
  await page.locator('#owner-screen .filters .chip[data-value="all"]').click();
  await page.locator(BILL('John')).waitFor({ timeout: STEP_MS });
  expectEqual(await page.locator('#owner-screen article.bill').count(), 2, 'bills shown under All');
  return chips;
}

// Contacts lists the seed's three buyers by name, with what each owes.
async function contactsTab(page) {
  await openTab(page, 'contacts');
  const rows = (await page.locator('#owner-screen .contact').allTextContents()).map((row) => row.replace(/\s+/g, ' ').trim());
  expectEqual(rows.length, 3, 'contacts');
  [['John', '₹18,000'], ['Priya', '₹25,000'], ['Ramesh', 'Nothing due']].forEach(([name, due], index) => {
    expectIncludes(rows[index], name, 'the contact row');
    expectIncludes(rows[index], due, `${name}'s row`);
  });
  await page.locator('#owner-screen button.contact', { hasText: 'John' }).click();
  await waitText(page, '#owner-screen .contact-sheet', '₹18,000');
  expectIncludes(await textOf(page, '#owner-screen .contact-sheet'), 'Not called yet', 'John\'s sheet');
  await page.locator('#owner-screen .contact-sheet .sheet-close').click();
  expectEqual(await page.locator('#owner-screen .contact-sheet').count(), 0, 'open contact sheets after Close');
  await openTab(page, 'owner');
  return 'John, Priya, Ramesh';
}

// The Dashboard opens with a greeting for the hour, the day's headline and whom to call (Priya, then John), with no
// row of buttons to the other tabs. Then the seed's numbers: ₹43,000 outstanding, ₹18,000 of it past 45 days,
// Priya's promise missed, and both bills in Unpaid. The age chart has four buckets.
async function dashboard(page) {
  await openTab(page, 'dashboard');
  const brief = (await textOf(page, '#owner-screen [aria-label="Today"]')).replace(/\s+/g, ' ');
  expectEqual(/Good (morning|afternoon|evening)/.test(brief), true, `the greeting in "${brief}"`);
  expectIncludes(brief, '2 buyers to call today. Start with Priya: ₹25,000, promise of 15 Nov missed.', 'the headline');
  expectEqual((await page.locator('#owner-screen .call-list .who strong').allTextContents()).join(', '), 'Priya, John', 'whom to call');
  expectEqual(await page.locator('#owner-screen .jumps').count(), 0, 'the row of buttons to the other tabs');
  const overview = (await textOf(page, '#owner-screen [aria-label="Overview"]')).replace(/\s+/g, ' ');
  ['₹43,000', '₹18,000', '0 of 1'].forEach((part) => expectIncludes(overview, part, 'the overview'));
  expectIncludes(await textOf(page, '#owner-screen [aria-label="Bills by group"]'), '2 · ₹43,000', 'Bills by group');
  expectEqual(await page.locator('#owner-screen [aria-label="Age of unpaid bills"] .bar-row').count(), 4, 'age buckets');
  await openTab(page, 'owner');
  return overview;
}

// The default demo, as a judge opens it: the 12 sample buyers are in from the start (14 bills, 15 contacts). On the
// Audit tab, "Last month" leaves the two October calls, "Dispute" leaves Abdul's, and its transcript opens in a sheet.
async function sampleBills(page) {
  await page.goto(page.url().replace('?sample=0', ''));
  await page.locator('#demo-reset').click();
  await waitText(page, '#owner-screen [aria-label="Overview"]', 'Outstanding'); // the default demo opens on Dashboard
  await page.locator('#owner-screen button.bar-row[data-value="callback"]').click();
  expectEqual(await page.locator('#owner-screen .filters .chip[data-value="callback"]').getAttribute('aria-pressed'), 'true', 'the Call back filter after a tap on its bar');
  await page.locator('#owner-screen .filters .chip[data-value="all"]').click();
  await openTab(page, 'bills');
  const chips = (await page.locator('#owner-screen .filters .chip').allTextContents()).join(' | ');
  expectEqual(chips, 'All14 | Active calls2 | Unpaid6 | Call back2 | Paused1 | Paid3', 'the filter row');
  await openTab(page, 'contacts');
  expectEqual(await page.locator('#owner-screen .contact').count(), 15, 'contacts');
  await page.locator('#contact-search').fill('silk');
  expectEqual((await page.locator('#owner-screen .contact .who strong').allTextContents()).join(', '), 'Meena', 'the search for "silk"');
  await page.locator('#contact-search').fill('');
  await page.locator('#owner-screen button[data-action="open-filters"]').click();
  await page.locator('#owner-screen .drawer .chip[data-action="contact-language"][data-value="en"]').click();
  expectEqual((await page.locator('#owner-screen .contact .who strong').allTextContents()).join(', '), 'David, John, Rahman', 'English buyers');
  await page.locator('#owner-screen .drawer .chip[data-action="contact-language"][data-value="all"]').click();
  await page.locator('#owner-screen .drawer .chip[data-action="contact-period"][data-value="last"]').click();
  expectEqual(await page.locator('#owner-screen .contact').count(), 4, 'buyers active last month');
  await page.locator('#owner-screen .drawer-foot button[data-action="close-filters"]').click();
  await waitText(page, '#owner-screen .pills', 'Last month'); // the filter that is on shows as a pill
  await page.locator('#owner-screen .pill[data-value="period"]').click();
  expectEqual(await page.locator('#owner-screen .contact').count(), 15, 'contacts after the pill is removed');
  await page.locator('#owner-screen .crm-bar button[data-action="add-contact"]').click();
  await page.locator('#contact-say').fill('Suresh, Suresh Textiles, Tiruppur, Tamil');
  await page.locator('#owner-screen button[data-action="contact-fill"]').click();
  expectEqual(await page.locator('#owner-screen .add-form input[name="business"]').inputValue(), 'Suresh Textiles', 'the business from the spoken line');
  await page.locator('#owner-screen .add-form button[type="submit"]').click();
  await waitText(page, '#owner-screen .list', 'Suresh added.');
  expectEqual(await page.locator('#owner-screen .contact').count(), 16, 'contacts after Add');
  await page.locator('#owner-screen .crm-bar button[data-action="open-import"]').click();
  await page.locator('#owner-screen button[data-action="import-contacts"]').click();
  expectEqual(await page.locator('#owner-screen .contact').count(), 26, 'contacts after the import');
  await page.locator('#owner-screen button.contact', { hasText: 'Karthik' }).click();
  await page.locator('#owner-screen .contact-sheet .jump[data-value="bills"]').click();
  await waitText(page, '#owner-screen .focus-pill', 'Showing Karthik');
  expectEqual(await page.locator('#owner-screen article.bill').count(), 1, 'bills shown for Karthik');
  await page.locator('#owner-screen .focus-pill button').click();
  expectEqual(await page.locator('#owner-screen article.bill').count(), 14, 'bills after the focus is cleared');
  await openTab(page, 'contacts');
  await page.locator('#owner-screen button.contact', { hasText: 'Karthik' }).click();
  await page.locator('#owner-screen .contact-sheet .jump[data-value="audit"]').click();
  await waitText(page, '#owner-screen .focus-pill', 'Showing Karthik');
  expectEqual(await page.locator('#owner-screen .audit-row').count(), 1, 'calls shown for Karthik');
  await page.locator('#owner-screen .focus-pill button').click();
  await openTab(page, 'audit');
  await page.locator('#owner-screen .chip[data-action="audit-period"][data-value="last"]').click();
  expectEqual(await page.locator('#owner-screen .audit-row').count(), 2, 'calls last month');
  await page.locator('#owner-screen .chip[data-action="audit-outcome"][data-value="dispute"]').click();
  expectIncludes(await textOf(page, '#owner-screen .audit-row'), 'Abdul', 'the disputed call');
  await press(page, '#owner-screen .audit-row', 'Transcript and data');
  await waitText(page, '#owner-screen .audit-sheet', 'Transcript');
  await page.locator('#owner-screen .audit-sheet .sheet-close').click();
  expectEqual(await page.locator('#owner-screen .audit-sheet').count(), 0, 'open transcript sheets after Close');
  await openTab(page, 'dashboard'); // Call on the first row of "Whom to call today" starts that buyer's call
  const first = await textOf(page, '#owner-screen .call-list li:first-child .who strong');
  await page.locator('#owner-screen .call-list li:first-child button[data-action="call-bill"]').click();
  await waitText(page, '#buyer-screen .caller', 'On call');
  expectIncludes(await textOf(page, '#buyer-label'), first, 'the buyer label after Call on the Dashboard');
  for (let i = 0; i < 2; i += 1) await press(page, '#buyer-screen .chips', 'Stay silent');
  await waitText(page, '#buyer-screen .caller', 'Call ended');
  await openTab(page, 'owner');
  await page.goto(`${page.url().split('?')[0]}?sample=0`); // back to the script mode for the last Round 2 step
  return chips;
}

export function round3Steps(page) {
  return {
    beforeDates: [
      ['the Audit tab shows Ramesh\'s call as high, with the owner\'s note, the transcript and the saved fields', () => auditTab(page)],
      ['Bills opens with the numbers: ₹83,000 outstanding, no average yet, 0 of 2 promises kept', () => numbersRow(page)],
      ['John\'s 66-day bill shows the interest estimate; Ramesh\'s 39-day bill shows none', () => interest(page)],
      ['"Mark paid" on John\'s bill makes it Paid, and the numbers change', () => markJohnPaid(page)],
      ['the ROI meter shows ₹18,000 recovered and 7 days sooner; on Settings, a bad rate is refused; 18% gives ₹62 saved', () => roiMeter(page)],
      ['the bill page shows an invoice number; a bad one is refused; a good one shows on the bill', () => invoiceNumber(page)],
      ['on Settings, a bad UPI ID is refused; a good one turns Pay now into a upi://pay link for ₹40,000', () => upi(page)],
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
      ['Bills shows one button for each group with its count; "Paid" shows no bill, and "All" shows both again', () => billFilters(page)],
      ['the Contacts tab lists John, Priya and Ramesh with what each owes; a tap opens John\'s sheet, and Close shuts it', () => contactsTab(page)],
      ['the Dashboard greets the owner, says to call Priya then John, has no row of tab buttons, and shows ₹43,000 outstanding, ₹18,000 past 45 days and four age buckets', () => dashboard(page)],
      ['"John pay pannittaaru" in Owner chat, then "Aamaa", marks John\'s bill Paid', () => chatPaid(page)],
      ['Priya says "inime call pannaadheenga": the call ends, Bills says "Asked not to call", and Call again is refused', () => stopCalling(page)],
      ['a WhatsApp bill above ₹1,00,000 keeps its Pay now link and says the UPI limit; one of ₹40,000 does not', () => upiLimit(page)],
      ['when the browser refuses to save, the date still moves and a quiet note says so', () => saveRefused(page)],
      ['the default demo has 14 bills and 15 contacts; the Contacts filters and jump buttons work; on Audit, "Last month" and "Dispute" leave Abdul\'s call, and its sheet opens and closes; Call on the Dashboard starts a call', () => sampleBills(page)],
    ],
  };
}
