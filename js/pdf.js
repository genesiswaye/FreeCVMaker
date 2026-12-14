/**
 * Builds a PDF file directly, for phones and tablets, where window.print()
 * often does nothing.
 *
 * The CV is laid out by the browser as usual, then each word, box, icon and
 * link is copied to the same position in a PDF. Text is real text in embedded
 * fonts, so it can be selected, searched and read by application systems.
 *
 * pdf-lib and the font files come from a CDN, on first use. The CV itself
 * never leaves the browser.
 */
import { createPreview } from './preview.js';
import { loadFont } from './fonts.js';

const PDF_LIB = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm';
const FONTKIT = 'https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/+esm';
const FONT_FILES = 'https://cdn.jsdelivr.net/fontsource/fonts';

const PX_TO_PT = 72 / 96;
const A4 = [595.28, 841.89];
/** Tried in order for characters the main file doesn't cover (e.g. ọ, ₦, Greek). */
const SUBSETS = ['latin', 'latin-ext', 'vietnamese', 'greek', 'cyrillic'];

/** @returns {Promise<Blob>} the CV as a PDF file */
export async function buildPdf(cv) {
  // Times New Roman can't be embedded (and Android doesn't have it); Tinos has the same letter widths.
  const font = cv.style.font === 'Times New Roman' ? 'Tinos' : cv.style.font;
  const printable = { ...cv, style: { ...cv.style, font } };

  let pdfLib;
  let fontkit;
  try {
    [pdfLib, { default: fontkit }] = await Promise.all([import(PDF_LIB), import(FONTKIT), loadFont(font)]);
  } catch {
    throw new Error('The PDF maker could not be loaded. Check your internet connection and try again.');
  }

  const doc = await pdfLib.PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`${cv.personal.name.trim() || 'My'} CV`);
  doc.setAuthor(cv.personal.name.trim());

  const host = document.createElement('div');
  host.className = 'pdf-host';
  host.innerHTML = '<div class="cv"></div><div class="cv measure"></div>';
  document.body.append(host);
  try {
    const [pagesEl, measureEl] = host.children;
    createPreview({ pagesEl, measureEl }).render(printable);
    const ctx = { pdfLib, doc, fonts: createFontSet(doc, font), images: new Map() };
    for (const pageEl of pagesEl.querySelectorAll('.page')) {
      await drawPage(ctx, doc.addPage(A4), pageEl);
    }
  } finally {
    host.remove();
  }
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

// ---------------------------------------------------------------------------
// Fonts
// ---------------------------------------------------------------------------

function createFontSet(doc, family) {
  const slug = family.toLowerCase().replace(/ /g, '-');
  const files = new Map();

  const load = (subset, weight, style) => {
    const path = `${slug}@latest/${subset}-${weight}-${style}.ttf`;
    if (!files.has(path)) {
      files.set(path, (async () => {
        const response = await fetch(`${FONT_FILES}/${path}`);
        if (response.status === 404) return null; // the font has no such file
        if (!response.ok) throw new Error();
        // No joined or swapped letter shapes: they can't be read back as plain text.
        const pdfFont = await doc.embedFont(await response.arrayBuffer(), { features: { liga: false, clig: false, calt: false } });
        return { pdfFont, chars: new Set(pdfFont.getCharacterSet()) };
      })().catch(() => {
        files.delete(path);
        throw new Error('A font could not be loaded. Check your internet connection and try again.');
      }));
    }
    return files.get(path);
  };

  return {
    /** Splits text into [{ text, font }]; font is null for characters no file covers. */
    async runs(text, bold, italic) {
      const runs = [];
      for (const char of text) {
        const font = await this.fontFor(char, bold ? 700 : 400, italic ? 'italic' : 'normal');
        const last = runs.at(-1);
        if (last && last.font === font) last.text += char;
        else runs.push({ text: char, font });
      }
      return runs;
    },
    async fontFor(char, weight, style) {
      for (const subset of SUBSETS) {
        const file = await load(subset, weight, style) ?? await load(subset, weight, 'normal');
        if (file?.chars.has(char.codePointAt(0))) return file.pdfFont;
      }
      return null;
    },
  };
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

async function drawPage(ctx, page, pageEl) {
  const { rgb } = ctx.pdfLib;
  const origin = pageEl.getBoundingClientRect();
  const fill = (color) => rgb(...color.map((c) => c / 255));
  const x = (px) => (px - origin.left) * PX_TO_PT;
  const y = (px) => A4[1] - (px - origin.top) * PX_TO_PT;
  const box = (left, top, width, height, color) => page.drawRectangle({
    x: x(left), y: y(top + height), width: width * PX_TO_PT, height: height * PX_TO_PT, color: fill(color),
  });
  const tools = { ...ctx, page, x, y, fill };

  // The vertical rule of the two-column layout, behind everything else.
  const rule = getComputedStyle(pageEl, '::before');
  if (rule.content !== 'none') {
    box(origin.left + parseFloat(rule.left), origin.top, parseFloat(rule.width), origin.height, toRgb(rule.backgroundColor));
  }

  const elements = [...pageEl.querySelectorAll('*')];
  for (const el of elements) {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const background = toRgb(style.backgroundColor);
    if (background) box(rect.left, rect.top, rect.width, rect.height, background);
    const border = parseFloat(style.borderBottomWidth);
    if (border && style.borderBottomStyle !== 'none') {
      box(rect.left, rect.bottom - border, rect.width, border, toRgb(style.borderBottomColor));
    }
  }

  for (const el of elements) {
    if (el.matches('svg')) await drawIcon(tools, el);
    if (el.matches('a[href]')) addLink(tools, el);
  }

  // Text goes in reading order, each bullet before its own line, so copying and
  // application systems get it in the right sequence.
  const walker = document.createTreeWalker(pageEl, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.TEXT_NODE) await drawTextNode(tools, node);
    else if (node.matches('li')) await drawListMarker(tools, node);
  }
}

/** Places every word exactly where the browser put it. */
async function drawTextNode(tools, node) {
  if (!node.data.trim()) return;
  const style = getComputedStyle(node.parentElement);
  const range = document.createRange();
  for (const { 0: word, index } of node.data.matchAll(/\S+/g)) {
    // A long word (such as a link) can wrap, so look for pieces on separate lines.
    let start = index;
    const end = index + word.length;
    while (start < end) {
      range.setStart(node, start);
      range.setEnd(node, end);
      let stop = end;
      if (range.getClientRects().length > 1) {
        const top = charRect(range, node, start).top;
        stop = start + 1;
        while (stop < end && Math.abs(charRect(range, node, stop).top - top) < 2) stop += 1;
        range.setStart(node, start);
        range.setEnd(node, stop);
      }
      const rect = range.getBoundingClientRect();
      const spaceAfter = stop === end && /\s/.test(node.data[end] ?? '') ? ' ' : '';
      await drawText(tools, node.data.slice(start, stop) + spaceAfter, rect, style);
      start = stop;
    }
  }
}

function charRect(range, node, index) {
  range.setStart(node, index);
  range.setEnd(node, index + 1);
  return range.getBoundingClientRect();
}

const canvasContext = document.createElement('canvas').getContext('2d', { willReadFrequently: true });

/** Distance from the top of a text box to its baseline, in px. */
function baselineOffset(style, height) {
  canvasContext.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = canvasContext.measureText('x');
  return (height - ascent - descent) / 2 + ascent;
}

async function drawText(tools, raw, rect, style) {
  const { page, pdfLib, fonts, x, y, fill } = tools;
  const text = style.textTransform === 'uppercase' ? raw.toUpperCase() : raw;
  const size = parseFloat(style.fontSize) * PX_TO_PT;
  const baseline = y(rect.top + baselineOffset(style, rect.height));
  const runs = await fonts.runs(text, Number(style.fontWeight) >= 600, style.fontStyle === 'italic');
  let spacing = (parseFloat(style.letterSpacing) || 0) * PX_TO_PT;

  // Browsers tuck pairs such as "AW" together and pdf-lib doesn't, so spread the
  // difference over the letters to give each word the width it has on screen.
  const word = text.trimEnd();
  if (rect.width && runs.every((run) => run.font)) {
    const natural = runs.reduce((sum, run) => sum + run.font.widthOfTextAtSize(run.text, size), 0)
      - (word.length < text.length ? runs.at(-1).font.widthOfTextAtSize(' ', size) : 0);
    spacing = (rect.width * PX_TO_PT - natural) / [...word].length;
  }

  let left = x(rect.left);
  if (spacing) page.pushOperators(pdfLib.setCharacterSpacing(spacing));
  for (const run of runs) {
    if (run.font) {
      page.drawText(run.text, { x: left, y: baseline, size, font: run.font, color: fill(toRgb(style.color)) });
      left += run.font.widthOfTextAtSize(run.text, size) + spacing * [...run.text].length;
    } else {
      left += await drawAsPicture(tools, run.text, left, baseline, style);
    }
  }
  if (spacing) page.pushOperators(pdfLib.setCharacterSpacing(0));
}

/** For characters the font doesn't have (e.g. emoji): draws what the browser shows. */
async function drawAsPicture({ doc, page }, text, left, baseline, style) {
  const scale = 6;
  const size = parseFloat(style.fontSize);
  const font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`;
  canvasContext.font = font;
  const width = canvasContext.measureText(text).width;
  if (!width) return 0;
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.ceil(width * scale), height: Math.ceil(size * 1.6 * scale) });
  const context = canvas.getContext('2d');
  context.scale(scale, scale);
  context.font = font;
  context.fillStyle = style.color;
  context.fillText(text, 0, size * 1.2);
  page.drawImage(await doc.embedPng(canvas.toDataURL('image/png')), {
    x: left, y: baseline - size * 0.4 * PX_TO_PT, width: width * PX_TO_PT, height: size * 1.6 * PX_TO_PT,
  });
  return width * PX_TO_PT;
}

/** The "•" of a bullet point, or the "·" between contact details. Neither is in the page's text. */
async function drawListMarker(tools, li) {
  const style = getComputedStyle(li);
  const line = li.getClientRects()[0];
  const separator = getComputedStyle(li, '::before');
  const size = parseFloat(style.fontSize);

  if (separator.content.includes('·')) {
    const rect = { left: line.left + parseFloat(separator.marginLeft), top: line.top, height: line.height };
    await drawText(tools, '· ', rect, separator);
  } else if (style.listStyleType === 'disc') {
    const rect = { left: line.left - size * 0.75, top: line.top, height: parseFloat(style.lineHeight) };
    await drawText(tools, '• ', rect, style);
  }
}

function addLink({ doc, page, pdfLib, x, y }, a) {
  const { PDFString } = pdfLib;
  for (const rect of a.getClientRects()) {
    page.node.addAnnot(doc.context.register(doc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [x(rect.left), y(rect.bottom), x(rect.right), y(rect.top)],
      Border: [0, 0, 0],
      A: { Type: 'Action', S: 'URI', URI: PDFString.of(a.href) },
    })));
  }
}

async function drawIcon({ doc, page, images, x, y }, svg) {
  const rect = svg.getBoundingClientRect();
  const { color } = getComputedStyle(svg);
  const key = svg.innerHTML + color;
  if (!images.has(key)) {
    const copy = svg.cloneNode(true);
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copy.setAttribute('width', '128');
    copy.setAttribute('height', '128');
    copy.setAttribute('color', `rgb(${toRgb(color).join(',')})`);
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(copy.outerHTML)}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
    canvas.getContext('2d').drawImage(image, 0, 0, 128, 128);
    images.set(key, await doc.embedPng(canvas.toDataURL('image/png')));
  }
  page.drawImage(images.get(key), {
    x: x(rect.left), y: y(rect.bottom), width: rect.width * PX_TO_PT, height: rect.height * PX_TO_PT,
  });
}

/** Any CSS colour → [r, g, b], or null if fully transparent. */
function toRgb(color) {
  canvasContext.clearRect(0, 0, 1, 1);
  canvasContext.fillStyle = color;
  canvasContext.fillRect(0, 0, 1, 1);
  const [r, g, b, alpha] = canvasContext.getImageData(0, 0, 1, 1).data;
  return alpha ? [r, g, b] : null;
}
