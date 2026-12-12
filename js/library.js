/**
 * The CV library: up to MAX_CVS CVs kept in localStorage.
 *
 * Storage layout:
 *   freecvmaker.library.v1   → { items: [{ id, name, updatedAt }] }
 *   freecvmaker.cv.<id>      → one CV (same format as an exported JSON file)
 */
import { normalizeCv } from './model.js';
import { uid } from './utils.js';

export const MAX_CVS = 10;

const INDEX_KEY = 'freecvmaker.library.v1';
const LEGACY_KEY = 'freecvmaker.cv.v1'; // single-CV storage from before the library existed
const cvKey = (id) => `freecvmaker.cv.${id}`;

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {() => object} makeFirstCv  Supplies the CV for a brand-new library.
 */
export function createLibrary(makeFirstCv) {
  let index = read(INDEX_KEY);

  if (!index || !Array.isArray(index.items)) {
    // First run: start with the CV saved by older versions, or the default.
    let first;
    try {
      first = normalizeCv(read(LEGACY_KEY));
    } catch {
      first = makeFirstCv();
    }
    const id = uid();
    index = { items: [{ id, name: 'My CV', updatedAt: Date.now() }] };
    if (write(cvKey(id), first) && write(INDEX_KEY, index)) localStorage.removeItem(LEGACY_KEY);
  }

  const saveIndex = () => write(INDEX_KEY, index);
  const find = (id) => index.items.find((item) => item.id === id);

  return {
    /** Newest first. */
    list: () => [...index.items].sort((a, b) => b.updatedAt - a.updatedAt),
    get: find,
    count: () => index.items.length,
    isFull: () => index.items.length >= MAX_CVS,

    /** The CV's data, or null if it is missing or unreadable. */
    load(id) {
      if (!find(id)) return null;
      try {
        return normalizeCv(read(cvKey(id)));
      } catch {
        return null;
      }
    },

    save(id, cv) {
      const item = find(id);
      if (!item || !write(cvKey(id), cv)) return false;
      item.updatedAt = Date.now();
      return saveIndex();
    },

    /** Adds a CV and returns its id. Throws when the library is full or storage fails. */
    create(cv, name) {
      if (index.items.length >= MAX_CVS) {
        throw new Error(`You can keep up to ${MAX_CVS} CVs. Delete one to make room.`);
      }
      const id = uid();
      if (!write(cvKey(id), cv)) throw new Error('Your browser storage is full.');
      index.items.push({ id, name: name.trim() || 'Untitled CV', updatedAt: Date.now() });
      saveIndex();
      return id;
    },

    rename(id, name) {
      const item = find(id);
      if (!item) return;
      item.name = name;
      saveIndex();
    },

    remove(id) {
      index.items = index.items.filter((item) => item.id !== id);
      localStorage.removeItem(cvKey(id));
      saveIndex();
    },
  };
}
