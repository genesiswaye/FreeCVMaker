/**
 * Reads an existing CV file into a FreeCVMaker CV:
 *   .json  a backup copy downloaded from FreeCVMaker (exact)
 *   .pdf   text extracted with pdf.js, then sorted into sections (best guess)
 *   .docx  paragraphs read from the Word file, then sorted into sections (best guess)
 *
 * Everything happens in the browser; the file is never uploaded. pdf.js is
 * loaded from a CDN the first time someone imports a PDF.
 */
import { normalizeCv, NOT_A_CV_FILE } from './model.js';
import { linesToCv } from './cvParser.js';

const PDFJS_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';

/**
 * @returns {Promise<{ cv: object, guessed: boolean }>} `guessed` is true when the
 *   layout was worked out from a PDF or Word file and should be checked.
 */
export async function readCvFile(file) {
  const ext = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const magic = String.fromCharCode(...head);

  if (ext === 'pdf' || magic === '%PDF-') {
    return { cv: normalizeCv(linesToCv(await pdfLines(file), 'pdf')), guessed: true };
  }
  if (ext === 'doc') {
    throw new Error('Older Word files (.doc) can’t be read. Open the file in Word, choose File → Save As, save it as a Word Document (.docx) or PDF, and import that instead.');
  }
  if (ext === 'docx' || magic.startsWith('PK')) {
    return { cv: normalizeCv(linesToCv(await docxLines(file), 'docx')), guessed: true };
  }
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error(NOT_A_CV_FILE);
  }
  return { cv: normalizeCv(data), guessed: false };
}

const NO_TEXT = 'No text could be found in this file. It may be a scanned image, or a PDF saved with “Microsoft Print to PDF”, which turns text into shapes. Try the original Word file, or a PDF saved another way.';

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

/**
 * One entry per visual line, top to bottom:
 *   { segments: string[], text, x, textX, size }
 * Text separated by a wide gap (e.g. a date column) becomes separate segments.
 */
export async function pdfLines(file) {
  let pdfjs;
  try {
    pdfjs = await import(`${PDFJS_URL}pdf.min.mjs`);
  } catch {
    throw new Error('Couldn’t load the PDF reader. Check your internet connection and try again.');
  }
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS_URL}pdf.worker.min.mjs`;

  let doc;
  try {
    doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  } catch (error) {
    throw new Error(error?.name === 'PasswordException'
      ? 'This PDF is password-protected. Remove the password and try again.'
      : 'This PDF could not be opened. It may be damaged.');
  }

  const lines = [];
  for (let n = 1; n <= doc.numPages; n += 1) {
    const page = await doc.getPage(n);
    const { items } = await page.getTextContent();
    lines.push(...groupIntoLines(items));
  }
  if (!lines.length) throw new Error(NO_TEXT);
  return lines;
}

function groupIntoLines(items) {
  const glyphs = items
    .filter((item) => item.str && item.str.trim())
    .map((item) => {
      const [a, b, , , x, y] = item.transform;
      const size = Math.hypot(a, b) || item.height || 10;
      return { str: item.str, x, y, w: item.width, size };
    })
    .sort((p, q) => q.y - p.y || p.x - q.x);

  // Items whose baselines are close belong to the same line.
  const rows = [];
  for (const g of glyphs) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - g.y) <= Math.max(row.size, g.size) * 0.45) {
      row.items.push(g);
      row.size = Math.max(row.size, g.size);
    } else {
      rows.push({ y: g.y, size: g.size, items: [g] });
    }
  }

  return rows.map(({ items: parts, size }) => {
    parts.sort((p, q) => p.x - q.x);
    const segments = [];
    const segX = [parts[0].x];
    let text = '';
    let prev = null;
    for (const part of parts) {
      if (prev) {
        const gap = part.x - (prev.x + prev.w);
        if (gap > size * 1.2) {
          segments.push(text);
          segX.push(part.x);
          text = '';
        } else if (gap > size * 0.12 && !/\s$/.test(text) && !/^\s/.test(part.str)) {
          text += ' ';
        }
      }
      text += part.str;
      prev = part;
    }
    segments.push(text);
    const kept = segments.map((s, i) => [s.replace(/\s+/g, ' ').trim(), segX[i]]).filter(([s]) => s);
    const right = Math.max(...parts.map((p) => p.x + p.w));
    return {
      segments: kept.map(([s]) => s), segX: kept.map(([, x]) => x),
      text: kept.map(([s]) => s).join(' '), x: parts[0].x, right, size,
    };
  }).filter((line) => line.text);
}

// ---------------------------------------------------------------------------
// Word (.docx)
// ---------------------------------------------------------------------------

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const NOT_DOCX = 'This Word file could not be read. Try saving it again as .docx or PDF.';

export async function docxLines(file) {
  const xml = await readZipEntry(await file.arrayBuffer(), 'word/document.xml');
  if (!xml) throw new Error(NOT_DOCX);
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const body = doc.getElementsByTagNameNS(W, 'body')[0];
  if (!body) throw new Error(NOT_DOCX);

  const lines = [];
  readBlocks(body, lines);
  if (!lines.length) throw new Error(NO_TEXT);
  return lines;
}

const children = (el, name) => [...el.children].filter((c) => c.namespaceURI === W && c.localName === name);
const child = (el, name) => children(el, name)[0] ?? null;
const attr = (el, name) => el?.getAttributeNS(W, name) ?? el?.getAttribute(`w:${name}`) ?? null;

/** Paragraphs, tables and content controls, in document order. */
function readBlocks(container, lines) {
  for (const el of container.children) {
    if (el.namespaceURI !== W) continue;
    if (el.localName === 'p') readParagraph(el, lines);
    else if (el.localName === 'tbl') readTable(el, lines);
    else if (el.localName === 'sdt') {
      const content = child(el, 'sdtContent');
      if (content) readBlocks(content, lines);
    }
  }
}

function readTable(table, lines) {
  for (const row of children(table, 'tr')) {
    const cells = children(row, 'tc').map((cell) => {
      const cellLines = [];
      readBlocks(cell, cellLines);
      return cellLines;
    });
    // A row of single-line cells (e.g. "Dates | Job title") reads as one line.
    if (cells.every((c) => c.length <= 1) && cells.some((c) => c.length)) {
      const parts = cells.flat();
      lines.push({ ...parts[0], segments: parts.flatMap((l) => l.segments), text: parts.map((l) => l.text).join(' ') });
    } else {
      cells.forEach((c) => lines.push(...c));
    }
  }
}

function readParagraph(p, lines) {
  const props = child(p, 'pPr');
  const style = attr(child(props ?? p, 'pStyle'), 'val') ?? '';
  const bullet = Boolean(props && child(props, 'numPr')) || /list/i.test(style);
  const heading = /^(heading|title|subtitle)/i.test(style) || Boolean(props && child(props, 'outlineLvl'));

  // Walk the runs; tabs split segments and line breaks split lines.
  const paragraphLines = [[]];
  let segment = '';
  let size = 0;
  const textBoxes = [];
  const flushSegment = () => { paragraphLines[paragraphLines.length - 1].push(segment); segment = ''; };

  const walk = (node) => {
    for (const el of node.children) {
      if (el.namespaceURI !== W) {
        walk(el); // e.g. hyperlinks from other namespaces, drawing wrappers
        continue;
      }
      switch (el.localName) {
        case 'pPr': case 'rPr': break;
        case 'txbxContent': textBoxes.push(el); break;
        case 'r': {
          const runProps = child(el, 'rPr');
          const sz = Number(attr(child(runProps ?? el, 'sz'), 'val'));
          if (sz) size = Math.max(size, sz / 2);
          const caps = runProps && child(runProps, 'caps') && attr(child(runProps, 'caps'), 'val') !== '0';
          for (const part of el.children) {
            if (part.localName === 't') segment += caps ? part.textContent.toUpperCase() : part.textContent;
            else if (part.localName === 'tab' || part.localName === 'ptab') flushSegment();
            else if (part.localName === 'br' || part.localName === 'cr') { flushSegment(); paragraphLines.push([]); }
            else if (part.localName === 'noBreakHyphen') segment += '-';
            else walk(part);
          }
          break;
        }
        default: walk(el);
      }
    }
  };
  walk(p);
  flushSegment();

  paragraphLines.forEach((segs, i) => {
    const segments = segs.map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (segments.length) {
      lines.push({ segments, text: segments.join(' '), bullet: bullet && i === 0, heading, size });
    }
  });
  textBoxes.forEach((box) => readBlocks(box, lines));
}

/**
 * Returns one file from a .docx (zip) archive as text, using the browser's
 * built-in DecompressionStream. Returns null if the file isn't there.
 */
async function readZipEntry(buffer, wanted) {
  const view = new DataView(buffer);
  let end = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error(NOT_DOCX);

  const decoder = new TextDecoder();
  const count = view.getUint16(end + 10, true);
  let ptr = view.getUint32(end + 16, true);
  for (let n = 0; n < count && view.getUint32(ptr, true) === 0x02014b50; n += 1) {
    const method = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const nameLength = view.getUint16(ptr + 28, true);
    const extraLength = view.getUint16(ptr + 30, true);
    const commentLength = view.getUint16(ptr + 32, true);
    const localHeader = view.getUint32(ptr + 42, true);
    const name = decoder.decode(new Uint8Array(buffer, ptr + 46, nameLength));

    if (name === wanted) {
      const start = localHeader + 30 + view.getUint16(localHeader + 26, true) + view.getUint16(localHeader + 28, true);
      const data = new Uint8Array(buffer, start, compressedSize);
      if (method === 0) return decoder.decode(data);
      if (method !== 8) throw new Error(NOT_DOCX);
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Response(stream).text();
    }
    ptr += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}
