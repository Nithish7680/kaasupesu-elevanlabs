// Saved data in this browser (Round 3, plan item 8): the date, the bills, the contacts and the setting. src/store.js
// decides what is trusted; this module only talks to localStorage. A refused or failed save gives back a one-line
// note for the page to show; the demo keeps working without it.
import { STORE_KEY, toSaved, fromSaved } from '/src/store.js';

const NOTES = {
  unreadable: 'Saved data could not be read, so the demo starts fresh.',
  unavailable: 'This browser keeps no saved data, so a reload starts the demo again.',
  refused: 'This change is not saved: the saved data would not load again.',
};

/**
 * What to start from: the saved data when it can be trusted, else the seed. A first visit is not an error.
 * @returns {{ data: object, note: string|null }}
 */
export function loadSaved(seed) {
  let raw = null;
  try {
    raw = localStorage.getItem(STORE_KEY);
  } catch (err) {
    console.warn('Saved data unavailable:', err.message);
    return { data: seed, note: NOTES.unavailable };
  }
  if (raw === null || raw === '') return { data: seed, note: null };
  const result = fromSaved(raw, seed);
  if (result.ok) return { data: result.data, note: null };
  console.warn('Saved data not used:', result.reason);
  return { data: seed, note: NOTES.unreadable };
}

/**
 * Saves the state, but only what would load again: a save that fromSaved refuses keeps the save before it.
 * @returns {string|null} a note for the page, or null when saved
 */
export function saveState(state, seed) {
  const saved = toSaved(state);
  const check = fromSaved(saved, seed);
  if (!check.ok) {
    console.warn('Not saved:', check.reason);
    return NOTES.refused;
  }
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(saved));
    return null;
  } catch (err) {
    console.warn('Not saved:', err.message);
    return NOTES.unavailable;
  }
}

export function clearSaved() {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch (err) {
    console.warn('Saved data not cleared:', err.message);
  }
}
