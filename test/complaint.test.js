// Tests for the MSME ODR complaint draft (src/complaint.js). The fixtures are this file's own.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { complaintReady, buildComplaint, complaintText } from '../src/complaint.js';
import { interestDue } from '../src/interest.js';

const deepFreeze = (value) => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
};

const TODAY = '2026-11-20';
const OWNER = deepFreeze({
  business: 'Lakshmi Fabrics', city: 'Tiruppur', udyamRegistered: true, size: 'micro', kind: 'manufacturer',
});
const JOHN = deepFreeze({ id: 'john', name: 'John', business: 'Metro Retail', city: 'Bengaluru', language: 'en' });
const PRIYA = deepFreeze({ id: 'priya', name: 'Priya', business: 'Kovai Stores', city: 'Coimbatore', language: 'ta' });

// A call record as Round 3 writes it, and one as Round 2 wrote it (no date, outcome or promisedDate).
const call = (date, outcome, promisedDate = null) => ({
  time: `${date.slice(8)} Nov, 3:42 pm`, turns: [], summary: { intent: outcome }, date, outcome, promisedDate, auto: false,
});
const OLD_CALL = deepFreeze({ time: '20 Nov, 3:42 pm', turns: [], summary: { intent: 'unclear' } });

// John: ₹18,000, bill 15 September (66 days old on 20 November), no promise.
const johnBill = (extra = {}) => deepFreeze({
  id: 'b-john', contactId: 'john', amount: 18000, billDate: '2026-09-15', promisedDate: null,
  paid: false, disputed: false, language: null, calls: [], ...extra,
});
// Priya: ₹25,000, bill 20 October (31 days old on 20 November), promised 15 November, missed. Round 2 shape.
const priyaBill = (extra = {}) => deepFreeze({
  id: 'b-priya', contactId: 'priya', amount: 25000, billDate: '2026-10-20', promisedDate: '2026-11-15',
  paid: false, disputed: false, language: null, calls: [], ...extra,
});
const TWO_CALLS = [call('2026-11-02', 'vague'), call('2026-11-12', 'call_later')];

const READY_BY_CALLS = [
  'MSME law covers the owner', 'Past the 45-day limit', 'Not paid', 'Not disputed', 'Two or more calls made',
];

test('ready when the law covers the owner, the bill is past the limit and two calls have failed', () => {
  const result = complaintReady({ bill: johnBill({ calls: TWO_CALLS }), contact: JOHN, owner: OWNER, today: TODAY });
  assert.deepEqual(result, { ready: true, reasons: READY_BY_CALLS });
});

test('ready when a promise made for after the limit was missed', () => {
  const bill = johnBill({
    calls: [call('2026-11-02', 'promised', '2026-11-10')],
    promisedDate: '2026-11-10',
    promises: [{ date: '2026-11-10', madeOn: '2026-11-02' }],
  });
  const result = complaintReady({ bill, contact: JOHN, owner: OWNER, today: TODAY });
  assert.equal(result.ready, true);
  assert.ok(result.reasons.includes('A promise after the limit was missed'));
});

test('not ready past the limit with fewer than two calls and no missed promise', () => {
  const result = complaintReady({ bill: johnBill({ calls: [call('2026-11-02', 'vague')] }), contact: JOHN, owner: OWNER, today: TODAY });
  assert.deepEqual(result, { ready: false, reasons: ['Chasing has not failed yet'] });
});

test('a promise not yet due does not count as missed', () => {
  const bill = johnBill({ promisedDate: '2026-11-30', promises: [{ date: '2026-11-30', madeOn: '2026-11-20' }] });
  assert.equal(complaintReady({ bill, contact: JOHN, owner: OWNER, today: TODAY }).ready, false);
});

test("Priya's bill is not ready on 20 November: inside the limit, and her missed promise fell inside it", () => {
  const result = complaintReady({ bill: priyaBill(), contact: PRIYA, owner: OWNER, today: TODAY });
  assert.deepEqual(result, { ready: false, reasons: ['Not past the 45-day limit yet', 'Chasing has not failed yet'] });
  // On 10 December she is past the limit, but the 15 November promise still fell inside it.
  const later = complaintReady({ bill: priyaBill(), contact: PRIYA, owner: OWNER, today: '2026-12-10' });
  assert.deepEqual(later, { ready: false, reasons: ['Chasing has not failed yet'] });
});

test('Round 2 call records count as calls', () => {
  const result = complaintReady({ bill: johnBill({ calls: [OLD_CALL, OLD_CALL] }), contact: JOHN, owner: OWNER, today: TODAY });
  assert.equal(result.ready, true);
});

test('never ready for a trader or a medium enterprise', () => {
  for (const owner of [{ ...OWNER, kind: 'trader' }, { ...OWNER, size: 'medium' }, { ...OWNER, udyamRegistered: false }]) {
    const result = complaintReady({ bill: johnBill({ calls: TWO_CALLS }), contact: JOHN, owner, today: TODAY });
    assert.deepEqual(result, { ready: false, reasons: ['MSME law does not cover the owner'] }, JSON.stringify(owner));
  }
});

test('never ready for a paid bill or a disputed bill', () => {
  const paid = complaintReady({ bill: johnBill({ calls: TWO_CALLS, paid: true }), contact: JOHN, owner: OWNER, today: TODAY });
  assert.deepEqual(paid, { ready: false, reasons: ['Paid'] });
  const disputed = complaintReady({ bill: johnBill({ calls: TWO_CALLS, disputed: true }), contact: JOHN, owner: OWNER, today: TODAY });
  assert.deepEqual(disputed, { ready: false, reasons: ['Disputed'] });
});

test('complaintReady rejects a missing bill, owner or bad date', () => {
  assert.throws(() => complaintReady({ contact: JOHN, owner: OWNER, today: TODAY }), /bill/);
  assert.throws(() => complaintReady({ bill: johnBill(), contact: JOHN, today: TODAY }), /owner/);
  assert.throws(() => complaintReady({ bill: johnBill(), contact: JOHN, owner: OWNER, today: '20 Nov' }), /ISO day/);
});

test("builds John's complaint from the bill, the buyer, the calls, the promises and the interest", () => {
  const bill = johnBill({
    calls: [OLD_CALL, call('2026-11-12', 'promised', '2026-11-16')],
    promisedDate: '2026-11-16',
    promises: [{ date: '2026-11-16', madeOn: '2026-11-12' }],
  });
  const complaint = buildComplaint({ bill, contact: JOHN, owner: OWNER, today: TODAY });
  assert.deepEqual(complaint, {
    supplier: { business: 'Lakshmi Fabrics', city: 'Tiruppur', size: 'micro', kind: 'manufacturer' },
    buyer: { name: 'John', business: 'Metro Retail', city: 'Bengaluru' },
    bill: { amount: 18000, billDate: '2026-09-15', daysOld: 66, dueBy: '2026-10-30' },
    interest: interestDue({ amount: 18000, billDate: '2026-09-15', today: TODAY }),
    calls: [
      { date: null, outcome: 'unclear', promisedDate: null },
      { date: '2026-11-12', outcome: 'promised', promisedDate: '2026-11-16' },
    ],
    promises: [{ date: '2026-11-16', madeOn: '2026-11-12' }],
    total: 18178.64, // 18000 + 178.64 (see test/interest.test.js)
    stillNeeded: [
      "The supplier's Udyam registration number",
      "The buyer's GSTIN or PAN",
      "The buyer's full postal address",
      'A copy of each invoice',
      'A copy of the purchase order',
      'Proof of delivery',
    ],
  });
});

test('an old bill with only promisedDate still lists its promise, once', () => {
  const complaint = buildComplaint({ bill: priyaBill(), contact: PRIYA, owner: OWNER, today: TODAY });
  assert.deepEqual(complaint.promises, [{ date: '2026-11-15', madeOn: null }]);
  assert.equal(complaint.interest.applies, false);
  assert.equal(complaint.total, 25000);
  assert.equal(complaint.bill.dueBy, '2026-12-04');
});

test('buildComplaint rejects a missing bill, buyer or owner', () => {
  assert.throws(() => buildComplaint({ contact: JOHN, owner: OWNER, today: TODAY }), /bill/);
  assert.throws(() => buildComplaint({ bill: johnBill(), owner: OWNER, today: TODAY }), /contact/);
  assert.throws(() => buildComplaint({ bill: johnBill(), contact: JOHN, today: TODAY }), /owner/);
});

test('the complaint carries the invoice number when the bill has one, and no line when it has none', () => {
  const withNo = buildComplaint({ bill: johnBill({ invoiceNo: 'LF-2026/094' }), contact: JOHN, owner: OWNER, today: TODAY });
  assert.equal(withNo.bill.invoiceNo, 'LF-2026/094');
  assert.match(complaintText(withNo), /^Invoice number: LF-2026\/094$/m);

  const without = buildComplaint({ bill: johnBill(), contact: JOHN, owner: OWNER, today: TODAY });
  assert.equal('invoiceNo' in without.bill, false);
  assert.doesNotMatch(complaintText(without), /Invoice number/);
});

test('the draft text says it awaits approval and that nothing has been filed', () => {
  const bill = johnBill({
    calls: [call('2026-11-12', 'promised', '2026-11-16')],
    promisedDate: '2026-11-16',
    promises: [{ date: '2026-11-16', madeOn: '2026-11-12' }],
  });
  const text = complaintText(buildComplaint({ bill, contact: JOHN, owner: OWNER, today: TODAY }));
  for (const part of [
    "This is a draft prepared for the owner's approval. Nothing has been filed.",
    'Lakshmi Fabrics, Tiruppur', 'Metro Retail', 'John', 'Bengaluru',
    '₹18,000.00', '15 September 2026', '30 October 2026', '66',
    '31 October 2026', 'Rate today: 17.25% a year (three times the RBI Bank Rate)', '₹178.64', '₹18,178.64',
    '12 November 2026: Promised, for 16 November 2026', '16 November 2026 (made on 12 November 2026)',
    "The supplier's Udyam registration number", 'Proof of delivery',
    'Micro and Small Enterprises Facilitation Council',
  ]) {
    assert.ok(text.includes(part), `missing: ${part}\n---\n${text}`);
  }
  assert.doesNotMatch(text, /undefined|null|NaN|\[object/);
});

test('the draft text handles no calls, no promises and no interest yet', () => {
  const text = complaintText(buildComplaint({
    bill: priyaBill({ promisedDate: null }), contact: PRIYA, owner: OWNER, today: TODAY,
  }));
  assert.ok(text.includes('No calls recorded.'));
  assert.ok(text.includes('No promises recorded.'));
  assert.ok(text.includes('No interest yet: the bill is inside the 45-day limit.'));
  assert.ok(text.includes('₹25,000.00'));
  assert.doesNotMatch(text, /undefined|null|NaN|\[object/);
});

test('a Round 2 call shows that its date was not recorded', () => {
  const text = complaintText(buildComplaint({ bill: johnBill({ calls: [OLD_CALL] }), contact: JOHN, owner: OWNER, today: TODAY }));
  assert.ok(text.includes('Date not recorded: Unclear'));
});

test('an owner with no Udyam field is not covered, and the reason says so', () => {
  const owner = { business: 'Lakshmi Fabrics', city: 'Tiruppur', size: 'micro', kind: 'manufacturer' };
  const result = complaintReady({ bill: johnBill({ calls: TWO_CALLS }), contact: JOHN, owner, today: TODAY });
  assert.deepEqual(result, { ready: false, reasons: ['MSME law does not cover the owner'] });
});

// Review finding (9 Dec): a bill older than the rate list must not break the draft.
test('a bill older than the rate list still gives a draft, which says the interest is not worked out', () => {
  const old = johnBill({ billDate: '2022-03-12', calls: [call('2026-11-01', 'vague'), call('2026-11-10', 'unclear')] });
  const draft = buildComplaint({ bill: old, contact: JOHN, owner: OWNER, today: TODAY });
  assert.equal(draft.interest.applies, false);
  assert.match(complaintText(draft), /not worked out/);
});
