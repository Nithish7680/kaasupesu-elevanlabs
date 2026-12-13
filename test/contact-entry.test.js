// Adding a contact (src/contact-entry.js): one spoken or typed line read into the fields, a check of the fields, and
// the simulated bulk import of a sample file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseContactLine, newContact, importContacts, IMPORT_ROWS } from '../src/contact-entry.js';
import { BILLS, CONTACTS, TODAY } from '../src/lines.js';
import { toSaved, fromSaved } from '../src/store.js';

test('parseContactLine reads a spoken line: name, business, city, language and phone', () => {
  assert.deepEqual(parseContactLine('Suresh, Suresh Textiles, Tiruppur, Tamil, 98400 12345'),
    { name: 'Suresh', business: 'Suresh Textiles', city: 'Tiruppur', language: 'ta', phone: '9840012345' });
});

test('parseContactLine drops "add contact", finds Hindi anywhere, and leaves a missing phone empty', () => {
  assert.deepEqual(parseContactLine('Add contact Neha, Neha Sarees, Varanasi, speaks Hindi'),
    { name: 'Neha', business: 'Neha Sarees', city: 'Varanasi', language: 'hi', phone: '' });
});

test('parseContactLine with nothing heard gives empty fields and English', () => {
  assert.deepEqual(parseContactLine(''), { name: '', business: '', city: '', language: 'en', phone: '' });
});

test('newContact builds a contact from the fields, with an id from the name', () => {
  const result = newContact({ name: 'Suresh', business: 'Suresh Textiles', city: 'Tiruppur', language: 'ta', phone: '98400 12345' }, CONTACTS);
  assert.equal(result.ok, true);
  assert.deepEqual(result.contact, {
    id: 'c-suresh', name: 'Suresh', business: 'Suresh Textiles', city: 'Tiruppur', language: 'ta', phone: '9840012345',
    callName: 'Suresh', ownerRef: 'Suresh', pronoun: 'they', aliases: ['suresh', 'suresh textiles'], paused: false, doNotCall: false,
  });
});

test('newContact refuses a missing name or business, a bad phone, or a name that is already a contact', () => {
  assert.equal(newContact({ name: '', business: 'X', language: 'en' }, CONTACTS).reason, 'Type the buyer\'s name.');
  assert.equal(newContact({ name: 'Asha', business: '', language: 'en' }, CONTACTS).reason, 'Type the business name.');
  assert.equal(newContact({ name: 'Asha', business: 'Asha Stores', language: 'en', phone: '123' }, CONTACTS).reason, 'A phone number has 10 digits.');
  assert.equal(newContact({ name: 'priya', business: 'Kovai Stores', language: 'ta' }, CONTACTS).reason, 'Priya is already a contact.');
});

test('newContact gives a new id when the first one is taken', () => {
  const taken = [...CONTACTS, { ...CONTACTS[0], id: 'c-asha', name: 'Asha K' }];
  assert.equal(newContact({ name: 'Asha', business: 'Asha Stores', language: 'en' }, taken).contact.id, 'c-asha-2');
});

test('importContacts adds the sample file\'s buyers once, and the result passes the saved-data checks', () => {
  const first = importContacts(CONTACTS);
  assert.equal(first.added, IMPORT_ROWS.length);
  assert.equal(first.contacts.length, CONTACTS.length + IMPORT_ROWS.length);
  assert.equal(importContacts(first.contacts).added, 0);
  const seed = { today: TODAY, bills: BILLS, contacts: CONTACTS, settings: { upiId: '', borrowRatePercent: null } };
  const loaded = fromSaved(JSON.stringify(toSaved({ ...seed, contacts: first.contacts })), seed);
  assert.equal(loaded.ok, true, loaded.reason);
});
