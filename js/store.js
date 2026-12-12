/**
 * Application state: the CV being edited plus its undo/redo history.
 * (Saving to localStorage is handled by library.js.)
 */
const HISTORY_LIMIT = 100;
const MERGE_WINDOW_MS = 1500;

/**
 * @param {object} initial  A normalized CV.
 * Listeners receive (cv, { structural, loaded }) — `structural` means the
 * editor's DOM must be rebuilt (sections/entries added, removed, reordered,
 * undo/redo); `loaded` means a different CV was opened, nothing was edited.
 */
export function createStore(initial) {
  let cv = initial;
  let past = [];
  let future = [];
  let lastMergeKey = null;
  let lastChange = 0;
  const listeners = new Set();

  const emit = (meta) => listeners.forEach((fn) => fn(cv, meta));
  const snapshot = () => JSON.stringify(cv);
  const pushPast = () => {
    past.push(snapshot());
    if (past.length > HISTORY_LIMIT) past.shift();
  };

  return {
    get: () => cv,

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    /**
     * Mutates the CV in place. Consecutive edits with the same `mergeKey`
     * (e.g. typing in one field) collapse into a single undo step.
     */
    update(mutate, { structural = false, mergeKey = null } = {}) {
      const now = Date.now();
      const merge = mergeKey !== null && mergeKey === lastMergeKey && now - lastChange < MERGE_WINDOW_MS;
      if (!merge) pushPast();
      future = [];
      lastMergeKey = mergeKey;
      lastChange = now;
      mutate(cv);
      emit({ structural });
    },

    /** Opens a different CV, with a fresh undo history. */
    load(next) {
      cv = next;
      past = [];
      future = [];
      lastMergeKey = null;
      emit({ structural: true, loaded: true });
    },

    /** Replaces the whole CV (import, reset) as one undoable step. */
    replace(next) {
      pushPast();
      future = [];
      lastMergeKey = null;
      cv = next;
      emit({ structural: true });
    },

    undo() {
      if (!past.length) return;
      future.push(snapshot());
      cv = JSON.parse(past.pop());
      lastMergeKey = null;
      emit({ structural: true });
    },

    redo() {
      if (!future.length) return;
      past.push(snapshot());
      cv = JSON.parse(future.pop());
      lastMergeKey = null;
      emit({ structural: true });
    },

    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };
}

/** Per-browser UI preferences (which cards are expanded, dialogs dismissed). */
const UI_KEY = 'freecvmaker.ui.v1';
/** Bump when the PDF instructions change, so people who dismissed them see them once more. */
const PDF_HINT_VERSION = 2;

export function createUiState() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(UI_KEY)) ?? {};
  } catch { /* storage unavailable */ }

  const ui = {
    open: new Set(Array.isArray(saved.open) ? saved.open : ['personal']),
    skipPdfHint: saved.skipPdfHint === PDF_HINT_VERSION,
    save() {
      try {
        localStorage.setItem(UI_KEY, JSON.stringify({
          open: [...ui.open],
          skipPdfHint: ui.skipPdfHint ? PDF_HINT_VERSION : false,
        }));
      } catch { /* storage unavailable */ }
    },
  };
  return ui;
}
