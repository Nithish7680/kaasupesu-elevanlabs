// Tests for the UPI ID check and the upi://pay link (Round 3, plan item 7). Pure: no network, no page.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isUpiId, upiLink } from '../src/upi.js';

const BILL_LINK = Object.freeze({
  upiId: 'lakshmi.fabrics@okhdfcbank',
  payee: 'Lakshmi Fabrics',
  amount: 40000,
  note: 'Bill of 12 Oct',
  ref: 'b-ramesh-2026-10-12',
});

// Splits a link into its parameters, decoding each value.
function paramsOf(link) {
  const [, query] = link.split('?');
  return query.split('&').map((pair) => {
    const [name, value] = pair.split('=');
    return [name, decodeURIComponent(value)];
  });
}
const param = (link, name) => paramsOf(link).find(([key]) => key === name)?.[1];

// Only characters that are safe in a URL and inside an HTML attribute.
const SAFE_LINK = /^upi:\/\/pay\?[A-Za-z0-9%._~=&-]+$/;

test('isUpiId accepts plausible UPI IDs', () => {
  // Arrange
  const ids = ['lakshmi.fabrics@okhdfcbank', '9876543210@ybl', 'shop_owner-1@paytm', 'ab@upi', 'Lakshmi.Fabrics@OKSBI'];

  // Act
  const results = ids.map(isUpiId);

  // Assert
  assert.deepEqual(results, ids.map(() => true));
});

test('isUpiId refuses text with spaces, two @ signs, URL characters or a bad handle', () => {
  // Arrange
  const bad = [
    '', 'no-at-sign', 'lakshmi fabrics@okhdfcbank', ' lakshmi@ybl', 'lakshmi@ybl ', 'lakshmi@ybl\n',
    'lakshmi@@ybl', 'lak@shmi@ybl', '@ybl', 'lakshmi@', 'lakshmi@ok-hdfc', 'lakshmi@ok.hdfc', 'lakshmi@ok_hdfc',
    'lakshmi@ybl?am=1', 'lakshmi@ybl&am=1', 'lakshmi@ybl#x', 'lak/shmi@ybl', 'lak%40shmi@ybl', 'javascript:x@ybl',
    'lak"shmi@ybl', "lak'shmi@ybl", 'lak<b>@ybl', 'லக்ஷ்மி@ybl', 'lakshmi@யபல்',
  ];

  // Act
  const accepted = bad.filter(isUpiId);

  // Assert
  assert.deepEqual(accepted, []);
});

test('isUpiId refuses IDs that are too short or too long', () => {
  // Arrange
  const bad = ['a@ybl', 'lakshmi@y', `${'a'.repeat(65)}@ybl`, `lakshmi@${'b'.repeat(33)}`, '.lakshmi@ybl', '-lakshmi@ybl'];
  const longest = [`${'a'.repeat(64)}@ybl`, `lakshmi@${'b'.repeat(32)}`];

  // Act and Assert
  assert.deepEqual(bad.filter(isUpiId), []);
  assert.deepEqual(longest.map(isUpiId), [true, true]);
});

test('isUpiId refuses anything that is not a string, even an array that prints as an ID', () => {
  // Arrange
  const bad = [null, undefined, 42, true, {}, ['lakshmi@ybl'], { toString: () => 'lakshmi@ybl' }];

  // Act
  const accepted = bad.filter(isUpiId);

  // Assert
  assert.deepEqual(accepted, []);
});

test('upiLink builds the upi://pay link with every parameter in order', () => {
  // Act
  const link = upiLink(BILL_LINK);

  // Assert
  assert.equal(
    link,
    'upi://pay?pa=lakshmi.fabrics%40okhdfcbank&pn=Lakshmi%20Fabrics&am=40000.00&cu=INR'
      + '&tn=Bill%20of%2012%20Oct&tr=b-ramesh-2026-10-12',
  );
});

test('upiLink writes the amount in rupees with two decimals', () => {
  // Arrange
  const amounts = [40000, 1234.5, 0.1 + 0.2, 99.999, 1];

  // Act
  const written = amounts.map((amount) => param(upiLink({ ...BILL_LINK, amount }), 'am'));

  // Assert
  assert.deepEqual(written, ['40000.00', '1234.50', '0.30', '100.00', '1.00']);
});

test('upiLink percent-encodes every value, so no text can add or cut a parameter', () => {
  // Arrange
  const payee = "A&B Traders #1 = 'best'? <b>\"x\"</b>";
  const note = 'Bill 1&am=1&pa=thief@ybl#frag';

  // Act
  const link = upiLink({ ...BILL_LINK, payee, note });

  // Assert
  assert.match(link, SAFE_LINK);
  assert.deepEqual(paramsOf(link).map(([name]) => name), ['pa', 'pn', 'am', 'cu', 'tn', 'tr']);
  assert.equal(param(link, 'pn'), payee);
  assert.equal(param(link, 'tn'), note);
  assert.equal(param(link, 'pa'), BILL_LINK.upiId);
});

test('upiLink cuts the note to 80 characters, without splitting a character', () => {
  // Arrange
  const long = 'x'.repeat(100);
  const emojiAtTheEdge = `${'x'.repeat(79)}😀tail`;

  // Act
  const cutLong = param(upiLink({ ...BILL_LINK, note: long }), 'tn');
  const cutEmoji = param(upiLink({ ...BILL_LINK, note: emojiAtTheEdge }), 'tn');

  // Assert
  assert.equal(cutLong, 'x'.repeat(80));
  assert.equal(cutEmoji, `${'x'.repeat(79)}😀`);
});

test('upiLink keeps only letters, digits and hyphens in the ref, then cuts it to 35', () => {
  // Arrange
  const messy = 'BILL #42 / Ramesh_ji: 12-Oct!';
  const long = `b-${'a'.repeat(50)}`;

  // Act
  const cleaned = param(upiLink({ ...BILL_LINK, ref: messy }), 'tr');
  const cut = param(upiLink({ ...BILL_LINK, ref: long }), 'tr');

  // Assert
  assert.equal(cleaned, 'BILL42Rameshji12-Oct');
  assert.equal(cut, `b-${'a'.repeat(33)}`);
});

test('upiLink puts line breaks and runs of spaces in the payee and note as one space', () => {
  // Act
  const link = upiLink({ ...BILL_LINK, payee: '  Lakshmi\n\tFabrics ', note: 'Bill\r\nof  12 Oct\u0007' });

  // Assert
  assert.equal(param(link, 'pn'), 'Lakshmi Fabrics');
  assert.equal(param(link, 'tn'), 'Bill of 12 Oct');
});

test('upiLink leaves out an empty payee, note or ref', () => {
  // Act
  const link = upiLink({ upiId: BILL_LINK.upiId, amount: 40000, payee: ' ', note: '', ref: '#!' });
  const bare = upiLink({ upiId: BILL_LINK.upiId, amount: 40000 });

  // Assert
  assert.equal(link, 'upi://pay?pa=lakshmi.fabrics%40okhdfcbank&am=40000.00&cu=INR');
  assert.equal(bare, link);
});

test('upiLink cuts the payee to 80 characters', () => {
  // Act
  const payee = param(upiLink({ ...BILL_LINK, payee: 'P'.repeat(120) }), 'pn');

  // Assert
  assert.equal(payee, 'P'.repeat(80));
});

test('upiLink throws a clear error for a bad UPI ID and builds no link', () => {
  // Arrange
  const bad = ['', 'lakshmi fabrics@ybl', 'x@ybl&am=1', 'lakshmi@ybl"><script>', null, undefined, 42];

  // Act and Assert
  for (const upiId of bad) {
    assert.throws(() => upiLink({ ...BILL_LINK, upiId }), { name: 'Error', message: /UPI ID/ });
  }
});

test('upiLink throws a clear error for an amount that is not a positive finite number', () => {
  // Arrange
  const bad = [0, -5, Number.NaN, Number.POSITIVE_INFINITY, '40000', null, undefined, 0.001, 1e21];

  // Act and Assert
  for (const amount of bad) {
    assert.throws(() => upiLink({ ...BILL_LINK, amount }), { name: 'Error', message: /amount/ });
  }
});

test('upiLink throws a clear error when it gets no details at all', () => {
  // Act and Assert
  assert.throws(() => upiLink(), { message: /UPI ID/ });
  assert.throws(() => upiLink(null), { message: /UPI ID/ });
});

test('upiLink ignores a payee, note or ref that is not text', () => {
  // Act
  const link = upiLink({ ...BILL_LINK, payee: 42, note: { toString: () => '&am=1' }, ref: ['x'] });

  // Assert
  assert.equal(link, 'upi://pay?pa=lakshmi.fabrics%40okhdfcbank&am=40000.00&cu=INR');
});

test('upiLink does not change its argument', () => {
  // Arrange
  const details = Object.freeze({ ...BILL_LINK });

  // Act
  const link = upiLink(details);

  // Assert
  assert.match(link, SAFE_LINK);
  assert.deepEqual(details, BILL_LINK);
});
