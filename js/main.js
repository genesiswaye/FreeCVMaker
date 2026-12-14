/**
 * Entry point. Three pages, chosen by the URL hash:
 *   #/          landing page
 *   #/cvs       My CVs (dashboard)
 *   #/cv/<id>   the editor for one CV
 */
import { DEFAULT_CV } from './defaultCv.js';
import { normalizeCv, createBlankCv, cloneCv } from './model.js';
import { createStore, createUiState } from './store.js';
import { createLibrary } from './library.js';
import { createDashboard } from './dashboard.js';
import { initLanding } from './landing.js';
import { renderEditor, bindEditor, revealField } from './editor.js';
import { createPreview } from './preview.js';
import { initStyleControls } from './styleControls.js';
import { exportJson, needsPdfFile, printPdf, savePdfFile } from './io.js';
import { readCvFile } from './importers.js';
import { loadFont } from './fonts.js';
import { debounce, escapeHtml } from './utils.js';
import { icon } from './icons.js';

const $ = (selector) => document.querySelector(selector);

const library = createLibrary(() => normalizeCv(DEFAULT_CV));
const store = createStore(createBlankCv());
const ui = createUiState();
const measureEl = $('#measure');

/** Id of the CV open in the editor, or null on the dashboard. */
let activeId = null;

// --- Editor -----------------------------------------------------------------
const editorEl = $('#editor');
const afterEditorRender = bindEditor(editorEl, $('#editor-pane'), store, ui);
const renderForm = () => {
  renderEditor(editorEl, store.get(), ui);
  afterEditorRender();
};

// --- Preview ----------------------------------------------------------------
const pagesEl = $('#pages');
const previewScroll = $('#preview-scroll');
const preview = createPreview({ pagesEl, measureEl });
const pageCount = $('#page-count');

let frame = 0;
function schedulePreview() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (!activeId) return;
    const n = preview.render(store.get());
    pageCount.textContent = `${n} page${n === 1 ? '' : 's'}`;
  });
}

// Click anything in the preview to jump to the field it came from.
pagesEl.addEventListener('click', (event) => {
  if (event.target.closest('a')) event.preventDefault(); // links are for the PDF, not the editor
  const target = event.target.closest('[data-goto]')?.dataset.goto;
  if (!target) return;
  document.body.dataset.view = 'edit'; // on phones, switch to the Edit tab
  revealField(editorEl, ui, target);
});

/** Scale the A4 pages down to fit the pane (CSS zoom keeps text crisp). */
const PAGE_WIDTH_PX = 210 * (96 / 25.4);
new ResizeObserver(([entry]) => {
  const available = entry.contentRect.width - 32;
  pagesEl.style.zoom = String(Math.min(1, Math.max(0.3, available / PAGE_WIDTH_PX)));
}).observe(previewScroll);

let currentFont = null;
function ensureFont(name) {
  if (name === currentFont) return;
  currentFont = name;
  loadFont(name).then(schedulePreview); // re-measure once the real font metrics are in
}

// --- Style toolbar ----------------------------------------------------------
const syncStyleControls = initStyleControls($('#style-bar'), store);

// --- Saving -----------------------------------------------------------------
let dirty = false;
let warnedSaveFailed = false;
const persist = debounce(() => {
  if (!dirty || !activeId) return;
  dirty = false;
  // Saving is silent; only a failure (storage full or blocked) is worth interrupting for.
  if (!library.save(activeId, store.get()) && !warnedSaveFailed) {
    warnedSaveFailed = true;
    alert('Your changes could not be saved in this browser (storage is full or blocked). Use File → Download backup copy to keep them.');
  }
}, 400);
window.addEventListener('beforeunload', () => persist.flush());

// --- CV name in the top bar --------------------------------------------------
const docName = $('#doc-name');
$('#back-to-list').innerHTML = `${icon('arrowLeft')}<span>My CVs</span>`;
docName.addEventListener('input', () => {
  if (activeId) library.rename(activeId, docName.value.trim() || 'Untitled CV');
});
docName.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') docName.blur();
});

// --- Undo / redo ------------------------------------------------------------
const undoBtn = $('#undo');
const redoBtn = $('#redo');
undoBtn.innerHTML = icon('undo');
redoBtn.innerHTML = icon('redo');
undoBtn.addEventListener('click', () => store.undo());
redoBtn.addEventListener('click', () => store.redo());

const isTextField = (el) => el.matches?.('input:not([type=checkbox]):not([type=color]):not([type=range]), textarea, select');
document.addEventListener('keydown', (event) => {
  if (!activeId || !(event.ctrlKey || event.metaKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  const isUndo = key === 'z' && !event.shiftKey;
  const isRedo = key === 'y' || (key === 'z' && event.shiftKey);
  if (!isUndo && !isRedo) return;
  // Inside a text field, the browser's own undo handles the field's text.
  if (isTextField(document.activeElement)) return;
  event.preventDefault();
  if (isUndo) store.undo();
  else store.redo();
});

const updateHistoryButtons = () => {
  undoBtn.disabled = !store.canUndo();
  redoBtn.disabled = !store.canRedo();
};

// --- File menu (editor) -----------------------------------------------------
const fileMenu = $('#file-menu');
const importInput = $('#import-input');

fileMenu.addEventListener('click', (event) => {
  const action = event.target.closest('[data-menu]')?.dataset.menu;
  if (!action) return;
  fileMenu.open = false;

  if (action === 'export-json') exportJson(store.get());
  if (action === 'import-json') importInput.click();
  if (action === 'load-default' && confirm('Replace this CV with the default CV? You can undo this.')) {
    store.replace(normalizeCv(DEFAULT_CV));
  }
  if (action === 'start-blank' && confirm('Clear this CV and start from a blank template? You can undo this.')) {
    store.replace(createBlankCv());
  }
});
document.addEventListener('click', (event) => {
  if (fileMenu.open && !fileMenu.contains(event.target)) fileMenu.open = false;
});

importInput.addEventListener('change', async () => {
  const [file] = importInput.files;
  importInput.value = '';
  if (!file) return;
  const done = busy();
  try {
    const { cv, guessed } = await readCvFile(file);
    if (!cv.personal.name && store.get().personal.name) cv.personal.name = store.get().personal.name;
    store.replace(cv);
    if (guessed) showImportNotice(file.name);
  } catch (error) {
    alert(`Could not import “${file.name}”.\n\n${error.message}`);
  } finally {
    done();
  }
});

/** Shows a "working" cursor while a file is read (loading the PDF reader can take a moment). */
function busy() {
  document.body.classList.add('is-busy');
  return () => document.body.classList.remove('is-busy');
}

// --- After importing a PDF or Word file --------------------------------------
const editorPane = $('#editor-pane');
function hideImportNotice() {
  editorPane.querySelector('.import-notice')?.remove();
}
function showImportNotice(fileName) {
  hideImportNotice();
  const notice = document.createElement('div');
  notice.className = 'import-notice';
  notice.setAttribute('role', 'status');
  notice.innerHTML = `
    <p><strong>Imported from “${escapeHtml(fileName)}”.</strong>
    CVs are laid out in many different ways, so please check each section: some text may have landed in the wrong field.
    You can move entries by dragging, and undo with Ctrl+Z.</p>
    <button type="button" class="icon-btn" aria-label="Dismiss">✕</button>`;
  notice.querySelector('button').addEventListener('click', hideImportNotice);
  editorPane.prepend(notice);
}

// --- PDF --------------------------------------------------------------------
const pdfButton = $('#download-pdf');
pdfButton.innerHTML = `${icon('download')}<span>Download PDF</span>`;
pdfButton.addEventListener('click', async () => {
  if (needsPdfFile()) {
    savePdfFile(store.get(), $('#pdf-file-dialog'));
    return;
  }
  cancelAnimationFrame(frame);
  await loadFont(store.get().style.font);
  preview.render(store.get());
  printPdf(store.get(), ui, $('#pdf-dialog'));
});

// --- Mobile edit / preview tabs ---------------------------------------------
document.querySelectorAll('[data-view-tab]').forEach((tab) => {
  tab.addEventListener('click', () => { document.body.dataset.view = tab.dataset.viewTab; });
});

// --- Dashboard --------------------------------------------------------------
const tryAction = (fn) => {
  try {
    fn();
  } catch (error) {
    alert(error.message);
  }
};

const dashboard = createDashboard({
  root: $('#dashboard'),
  library,
  measureEl,
  actions: {
    create: () => tryAction(() => {
      const id = library.create(createBlankCv(), 'Untitled CV');
      location.hash = `#/cv/${id}`;
      requestAnimationFrame(() => docName.select()); // invite a name straight away
    }),
    duplicate: (id) => tryAction(() => {
      const source = library.load(id);
      if (!source) throw new Error('That CV could not be read.');
      library.create(cloneCv(source), `${library.get(id).name} (copy)`.slice(0, 60));
      dashboard.render();
    }),
    exportJson: (id) => {
      const cv = library.load(id);
      if (cv) exportJson(cv);
    },
    remove: (id) => {
      const { name } = library.get(id);
      if (!confirm(`Delete “${name}”?\n\nThis can't be undone. Download a backup copy first if you might want it back.`)) return;
      library.remove(id);
      dashboard.render();
    },
    rename: (id, name) => library.rename(id, name),
    importFile: async (file) => {
      const done = busy();
      try {
        const { cv, guessed } = await readCvFile(file);
        const name = cv.personal.name.trim() || file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ');
        const id = library.create(cv, name);
        location.hash = `#/cv/${id}`; // open it so it can be checked straight away
        if (guessed) showImportNotice(file.name);
      } catch (error) {
        alert(`Could not import “${file.name}”.\n\n${error.message}`);
      } finally {
        done();
      }
    },
  },
});

// --- Routing ----------------------------------------------------------------
function showDashboard() {
  persist.flush();
  hideImportNotice();
  activeId = null;
  document.body.dataset.page = 'dashboard';
  document.title = 'My CVs · FreeCVMaker';
  dashboard.render();
}

function openCv(id) {
  persist.flush();
  const cv = library.load(id);
  if (!cv) {
    location.replace('#/cvs');
    return;
  }
  activeId = id;
  docName.value = library.get(id).name;
  document.body.dataset.page = 'editor';
  document.body.dataset.view = 'edit';
  document.title = `${library.get(id).name} · FreeCVMaker`;
  store.load(cv);
  previewScroll.scrollTop = 0;
  $('#editor-pane').scrollTop = 0;
}

function showLanding() {
  persist.flush();
  hideImportNotice();
  activeId = null;
  document.body.dataset.page = 'landing';
  document.title = 'FreeCVMaker · Free CV builder';
  $('#landing').scrollTop = 0;
}

function route() {
  const match = location.hash.match(/^#\/cv\/([^/]+)$/);
  if (match) openCv(decodeURIComponent(match[1]));
  else if (/^#\/cvs\/?$/.test(location.hash)) showDashboard();
  else showLanding();
}

// --- Wiring -----------------------------------------------------------------
store.subscribe((cv, { structural, loaded }) => {
  if (structural) renderForm();
  syncStyleControls(cv.style);
  ensureFont(cv.style.font);
  schedulePreview();
  updateHistoryButtons();
  if (loaded) return; // just opened, nothing to save
  dirty = true;
  persist();
});

initLanding($('#landing'));
window.addEventListener('hashchange', route);
route();
