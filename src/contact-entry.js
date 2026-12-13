// Adding a contact: one spoken or typed line read into the fields ("Suresh, Suresh Textiles, Tiruppur, Tamil,
// 98400 12345"), a check of the fields, and a simulated bulk import of a sample file. Pure: nothing here changes its
// arguments, and nothing reads a file.

export const IMPORT_FILE = 'buyers.csv'; // a sample file: the import is simulated, and no file is read
export const IMPORT_ROWS = Object.freeze([
  ['Arjun', 'Arjun Handlooms', 'Salem', 'ta'], ['Kavita', 'Kavita Creations', 'Pune', 'hi'],
  ['Mohan', 'Mohan Cotton Mills', 'Coimbatore', 'ta'], ['Fatima', 'Fatima Fashions', 'Hyderabad', 'hi'],
  ['Peter', 'Peter & Co', 'Kochi', 'en'], ['Lalitha', 'Lalitha Silks', 'Madurai', 'ta'],
  ['Rajesh', 'Rajesh Traders', 'Jaipur', 'hi'], ['Divya', 'Divya Boutique', 'Chennai', 'ta'],
  ['Imran', 'Imran Exports', 'Mumbai', 'hi'], ['Grace', 'Grace Garments', 'Bengaluru', 'en'],
].map(([name, business, city, language]) => Object.freeze({ name, business, city, language, phone: '' })));

const LANGUAGES = Object.freeze(['hi', 'ta', 'en']);
const LANGUAGE_WORDS = Object.freeze([
  [/\b(hindi|hindhi)\b|हिंदी|हिन्दी|ஹிந்தி/i, 'hi'],
  [/\b(tamil|thamizh|tamizh)\b|தமிழ்/i, 'ta'],
  [/\benglish\b|இங்கிலீஷ்/i, 'en'],
]);
const FILLER = /\b(add|new)\s+(a\s+)?(contact|buyer)\b|\b(speaks|language|number|phone|mobile)\b/gi;
const PHONE = /(?:\+?91[\s-]?)?(\d[\d\s-]{8,13}\d)/;
const PHONE_DIGITS = 10;
const TEXT_MAX = 40; // a name, a business or a city

const digitsOf = (value) => String(value ?? '').replace(/\D/g, '');
const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, TEXT_MAX);

/** Reads one spoken or typed line into { name, business, city, language, phone }. A missing part is empty. */
export function parseContactLine(text) {
  const raw = String(text ?? '');
  const phoneMatch = raw.match(PHONE);
  const phoneDigits = phoneMatch ? digitsOf(phoneMatch[1]) : '';
  const phone = phoneDigits.length >= PHONE_DIGITS ? phoneDigits.slice(-PHONE_DIGITS) : '';
  const language = LANGUAGE_WORDS.find(([pattern]) => pattern.test(raw))?.[1] ?? 'en';
  const withoutPhone = phone ? raw.replace(phoneMatch[0], ' ') : raw;
  const words = LANGUAGE_WORDS.reduce((rest, [pattern]) => rest.replace(new RegExp(pattern.source, 'gi'), ' '), withoutPhone)
    .replace(FILLER, ' ');
  const [name = '', business = '', city = ''] = words.split(',').map(clean).filter(Boolean);
  return { name, business, city, language, phone };
}

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function freeId(base, contacts) {
  const ids = new Set(contacts.map((contact) => contact.id));
  if (!ids.has(base)) return base;
  const n = Array.from({ length: contacts.length + 1 }, (_, i) => i + 2).find((i) => !ids.has(`${base}-${i}`));
  return `${base}-${n}`;
}

/**
 * Checks the fields of a new contact. Gives { ok: true, contact } or { ok: false, reason } for the screen.
 * @param {{ name?: string, business?: string, city?: string, language?: string, phone?: string }} fields
 * @param {object[]} contacts the contacts there are now
 */
export function newContact(fields, contacts) {
  const name = clean(fields.name);
  const business = clean(fields.business);
  const phone = digitsOf(fields.phone);
  if (!name) return { ok: false, reason: 'Type the buyer\'s name.' };
  if (!business) return { ok: false, reason: 'Type the business name.' };
  if (!LANGUAGES.includes(fields.language)) return { ok: false, reason: 'Pick Hindi, Tamil or English.' };
  if (phone && phone.length !== PHONE_DIGITS) return { ok: false, reason: 'A phone number has 10 digits.' };
  const same = contacts.find((contact) => contact.name.toLowerCase() === name.toLowerCase());
  if (same) return { ok: false, reason: `${same.name} is already a contact.` };
  const id = freeId(`c-${slug(name) || contacts.length + 1}`, contacts);
  return {
    ok: true,
    contact: {
      id, name, business, city: clean(fields.city), language: fields.language, phone,
      callName: name, ownerRef: name, pronoun: 'they', aliases: [name.toLowerCase(), business.toLowerCase()],
      paused: false, doNotCall: false,
    },
  };
}

/** Adds the sample file's buyers that are not contacts yet. Gives the new list and how many it added. */
export function importContacts(contacts) {
  const list = IMPORT_ROWS.reduce((all, row) => {
    const result = newContact(row, all);
    return result.ok ? [...all, result.contact] : all;
  }, contacts);
  return { contacts: list, added: list.length - contacts.length };
}
