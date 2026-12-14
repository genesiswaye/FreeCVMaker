/** Backup copies (JSON files) and PDF export. Importing is in importers.js. */
import { downloadFile, slugify } from './utils.js';

export function exportJson(cv) {
  const name = cv.personal.name.trim() || 'cv';
  downloadFile(`${slugify(name)}-cv.json`, `${JSON.stringify(cv, null, 2)}\n`);
}

/** Phones and tablets get a PDF file; window.print() often does nothing there. */
export const needsPdfFile = () => window.matchMedia('(pointer: coarse), (max-width: 900px)').matches;

/** Makes a PDF file and offers it in a sheet, with buttons to save or share it. */
export async function savePdfFile(cv, dialog) {
  const status = dialog.querySelector('[data-pdf-status]');
  const ready = dialog.querySelector('[data-pdf-ready]');
  const save = dialog.querySelector('[data-pdf-save]');
  const share = dialog.querySelector('[data-pdf-share]');
  let url = null;
  let closed = false;

  status.textContent = 'Making your PDF…';
  ready.hidden = true;
  dialog.addEventListener('close', () => {
    closed = true;
    // Phones may still be reading the file after the sheet closes.
    if (url) setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }, { once: true });
  dialog.showModal();

  try {
    const { buildPdf } = await import('./pdf.js');
    const blob = await buildPdf(cv);
    if (closed) return;
    const file = new File([blob], `${cv.personal.name.trim() || 'My'} CV.pdf`, { type: 'application/pdf' });
    url = URL.createObjectURL(file);
    save.href = url;
    save.download = file.name;
    share.hidden = !navigator.canShare?.({ files: [file] });
    share.onclick = () => navigator.share({ files: [file] }).catch(() => {}); // cancelled
    status.textContent = 'Your PDF is ready.';
    ready.hidden = false;
    save.focus();
  } catch (error) {
    console.error(error);
    status.textContent = `The PDF could not be made. ${error.message}`;
  }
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
