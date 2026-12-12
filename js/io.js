/** Backup copies (JSON files) and PDF export (via the browser's print-to-PDF). Importing is in importers.js. */
import { downloadFile, slugify } from './utils.js';

export function exportJson(cv) {
  const name = cv.personal.name.trim() || 'cv';
  downloadFile(`${slugify(name)}-cv.json`, `${JSON.stringify(cv, null, 2)}\n`);
}

/**
 * Opens the print dialog. The print stylesheet hides everything except the
 * A4 pages, sets zero page margins (so no browser header/footer fits) and
 * keeps text as real text, so the saved PDF is selectable and searchable.
 */
export function printPdf(cv, ui, dialog) {
  const print = () => {
    const previousTitle = document.title;
    // Browsers use the document title as the suggested PDF file name.
    document.title = `${cv.personal.name.trim() || 'My'} CV`;
    window.addEventListener('afterprint', () => { document.title = previousTitle; }, { once: true });
    window.print();
  };

  if (ui.skipPdfHint || typeof dialog.showModal !== 'function') {
    print();
    return;
  }

  dialog.returnValue = '';
  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'print') return;
    if (dialog.querySelector('[name="dont-show"]').checked) {
      ui.skipPdfHint = true;
      ui.save();
    }
    // Let the dialog finish closing before the print window takes over.
    setTimeout(print, 50);
  }, { once: true });
  dialog.showModal();
}
