// The supplier's own UPI ID and the upi://pay link for a bill (Round 3, plan item 7).
// Pure: no network, no page. The link goes into an href, so every value is checked or percent-encoded first.
// Parameter names (pa, pn, am, cu, tn, tr) follow NPCI's UPI linking specification, as Google Pay's developer
// page lists them. A link to a personal UPI ID may be refused by the payer's app (notes/round3/whatsapp-upi.md).

// name@handle: letters, digits, dot, hyphen and underscore before the @ (starting with a letter or a digit),
// letters and digits after it. ASCII only, and no `i` flag, so the classes say exactly what they allow.
const UPI_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{1,63}@[A-Za-z0-9]{2,32}$/;

const PAYEE_MAX = 80; // the same cap as a stored name
const NOTE_MAX = 80;
const REF_MAX = 35; // NPCI: a transaction reference of up to 35 characters
const PAISE_PER_RUPEE = 100;
const MIN_AMOUNT = 1 / PAISE_PER_RUPEE; // one paisa: anything less is written as 0.00
const MAX_AMOUNT = Number.MAX_SAFE_INTEGER / PAISE_PER_RUPEE; // above this, paise are no longer exact

/**
 * True for a plausible UPI ID such as "lakshmi.fabrics@okhdfcbank"; false for anything else.
 * @param {unknown} text
 * @returns {boolean}
 */
export function isUpiId(text) {
  return typeof text === 'string' && UPI_ID.test(text);
}

/**
 * The upi://pay link for one payment. Throws an Error for a bad UPI ID or a bad amount.
 * An empty payee, note or ref is left out of the link; a value that is not text counts as empty.
 * @param {{ upiId: string, payee?: string, amount: number, note?: string, ref?: string }} details
 * @returns {string}
 */
export function upiLink(details) {
  const { upiId, payee, amount, note, ref } = details ?? {};
  if (!isUpiId(upiId)) throw new Error('upiLink: the UPI ID is not valid (expected name@handle)');
  if (!isPayableAmount(amount)) throw new Error('upiLink: the amount must be a positive finite number of rupees');
  const params = [
    ['pa', upiId],
    ['pn', cutChars(oneLine(textOf(payee)), PAYEE_MAX)],
    ['am', amount.toFixed(2)],
    ['cu', 'INR'],
    ['tn', cutChars(oneLine(textOf(note)), NOTE_MAX)],
    ['tr', textOf(ref).replace(/[^A-Za-z0-9-]/g, '').slice(0, REF_MAX)],
  ];
  const query = params.filter(([, value]) => value !== '').map(([name, value]) => `${name}=${encode(value)}`);
  return `upi://pay?${query.join('&')}`;
}

function isPayableAmount(amount) {
  return typeof amount === 'number' && Number.isFinite(amount) && amount >= MIN_AMOUNT && amount <= MAX_AMOUNT;
}

const textOf = (value) => (typeof value === 'string' ? value : '');

// Line breaks, tabs, other control characters and runs of spaces become one space.
const oneLine = (text) => text.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim();

// Cut by characters, not UTF-16 units: half an emoji is a lone surrogate, which encodeURIComponent refuses.
function cutChars(text, max) {
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max).join('') : text;
}

// RFC 3986 percent-encoding: encodeURIComponent also leaves ! ' ( ) * as they are, and ' can end an attribute.
const encode = (value) => encodeURIComponent(value)
  .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
