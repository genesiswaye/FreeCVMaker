/**
 * The "My CVs" page: a grid of saved CVs with thumbnails, and actions to
 * open, rename, duplicate, export, delete, create and import.
 */
import { MAX_CVS } from './library.js';
import { firstPageHtml } from './preview.js';
import { loadFont } from './fonts.js';
import { escapeHtml as esc } from './utils.js';
import { icon } from './icons.js';

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const UNITS = [['year', 31536e6], ['month', 2592e6], ['week', 6048e5], ['day', 864e5], ['hour', 36e5], ['minute', 6e4]];

function timeAgo(timestamp) {
  const elapsed = Date.now() - timestamp;
  for (const [unit, ms] of UNITS) {
    if (elapsed >= ms) return relative.format(-Math.floor(elapsed / ms), unit);
  }
  return 'just now';
}

/**
 * @param {object} options
 * @param {HTMLElement} options.root       The dashboard <main>.
 * @param {object} options.library        From createLibrary().
 * @param {HTMLElement} options.measureEl  Off-screen element used to lay out thumbnails.
 * @param {object} options.actions        { create, duplicate, exportJson, remove, importFile, rename }
 */
export function createDashboard({ root, library, measureEl, actions }) {
  const grid = root.querySelector('#cv-grid');
  const count = root.querySelector('#dashboard-count');
  const newButton = root.querySelector('[data-dash="new"]');
  const importButton = root.querySelector('[data-dash="import"]');
  const importInput = root.querySelector('#dashboard-import');

  newButton.innerHTML = `${icon('plus')}<span>New CV</span>`;
  importButton.innerHTML = `${icon('upload')}<span>Import existing CV</span>`;
  importButton.title = 'Import a PDF, a Word document (.docx) or a FreeCVMaker backup copy';

  const card = (item) => `
    <li class="cv-card" data-id="${esc(item.id)}">
      <div class="cv-thumb" data-dash="open" title="Open ${esc(item.name)}">
        <div class="cv-thumb-page" data-thumb inert aria-hidden="true"></div>
      </div>
      <div class="cv-card-body">
        <input class="cv-card-name" data-dash="rename" value="${esc(item.name)}"
          aria-label="CV name" maxlength="60" autocomplete="off">
        <p class="cv-card-meta">Edited ${esc(timeAgo(item.updatedAt))}</p>
        <div class="cv-card-actions">
          <a class="btn btn-light btn-sm" href="#/cv/${encodeURIComponent(item.id)}">Open</a>
          <span class="cv-card-icons">
            <button type="button" class="icon-btn" data-dash="duplicate" title="Duplicate" aria-label="Duplicate ${esc(item.name)}">${icon('copy')}</button>
            <button type="button" class="icon-btn" data-dash="export" title="Download backup copy" aria-label="Download a backup copy of ${esc(item.name)}">${icon('download')}</button>
            <button type="button" class="icon-btn" data-dash="delete" title="Delete" aria-label="Delete ${esc(item.name)}">${icon('trash')}</button>
          </span>
        </div>
      </div>
    </li>`;

  const newCard = () => `
    <li>
      <button type="button" class="cv-card cv-card--new" data-dash="new">
        ${icon('plus', 'icon icon-lg')}
        <span>New CV</span>
        <span class="cv-card-meta">Start from a blank template</span>
      </button>
    </li>`;

  /** Lays out each CV's first page into its card (synchronous, then again once fonts load). */
  function renderThumbnails() {
    grid.querySelectorAll('.cv-card[data-id]').forEach((el) => {
      const cv = library.load(el.dataset.id);
      el.querySelector('[data-thumb]').innerHTML = cv ? firstPageHtml(cv, measureEl) : '';
    });
  }

  function render() {
    const items = library.list();
    const full = library.isFull();
    count.textContent = `${items.length} of ${MAX_CVS} CVs · saved in this browser`;
    for (const button of [newButton, importButton]) {
      button.disabled = full;
      if (full) button.title = `You can keep up to ${MAX_CVS} CVs. Delete one to make room.`;
      else if (button === importButton) button.title = 'Import a PDF, a Word document (.docx) or a FreeCVMaker backup copy';
      else button.title = '';
    }
    grid.innerHTML = items.map(card).join('') + (full ? '' : newCard());
    renderThumbnails();

    const fonts = new Set(items.map((item) => library.load(item.id)?.style.font).filter(Boolean));
    Promise.all([...fonts].map(loadFont)).then(() => {
      if (!root.hidden && document.body.dataset.page === 'dashboard') renderThumbnails();
    });
  }

  root.addEventListener('click', (event) => {
    const target = event.target.closest('[data-dash]');
    if (!target) return;
    const id = target.closest('.cv-card[data-id]')?.dataset.id;
    switch (target.dataset.dash) {
      case 'open': location.hash = `#/cv/${encodeURIComponent(id)}`; break;
      case 'new': actions.create(); break;
      case 'import': importInput.click(); break;
      case 'duplicate': actions.duplicate(id); break;
      case 'export': actions.exportJson(id); break;
      case 'delete': actions.remove(id); break;
      default:
    }
  });

  // Rename on blur / Enter; an empty name falls back to "Untitled CV".
  root.addEventListener('change', (event) => {
    if (event.target.dataset.dash !== 'rename') return;
    const id = event.target.closest('.cv-card').dataset.id;
    const name = event.target.value.trim() || 'Untitled CV';
    event.target.value = name;
    actions.rename(id, name);
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target.dataset.dash === 'rename') event.target.blur();
  });

  importInput.addEventListener('change', () => {
    const [file] = importInput.files;
    importInput.value = '';
    if (file) actions.importFile(file);
  });

  return { render };
}
