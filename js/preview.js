/**
 * Live A4 preview with real pagination.
 *
 * The CV is turned into a flat list of "blocks" (header, section heading,
 * entry heading, single bullet, …). Blocks are rendered once into an
 * off-screen measuring page, then packed into fixed-height A4 pages. The very
 * same page elements are what gets printed, so the PDF matches the preview.
 */
import { fontStack } from './fonts.js';
import { escapeHtml as esc, inlineMarkup as md } from './utils.js';
import { icon } from './icons.js';
import { dateRange } from './dates.js';
import { isCompact, visibleEntry } from './sectionTypes.js';

const MM_TO_PX = 96 / 25.4;
const PAGE_HEIGHT_MM = 297;

/**
 * @typedef {{ html: string, keepWithNext?: boolean }} Block
 */

export function createPreview({ pagesEl, measureEl }) {
  return {
    /** Renders the CV and returns the number of pages. */
    render(cv) {
      const pages = layoutPages(cv, measureEl);
      applyStyle(pagesEl, cv.style);
      pagesEl.innerHTML = pages.join('');
      return pages.length;
    },
  };
}

/**
 * Static HTML of a CV's first page, for dashboard thumbnails. The wrapper
 * carries the style classes and variables, so it renders on its own.
 */
export function firstPageHtml(cv, measureEl) {
  const [first] = layoutPages(cv, measureEl);
  const vars = Object.entries(styleVars(cv.style)).map(([k, v]) => `${k}:${v}`).join(';');
  return `<div class="cv ${styleModifiers(cv.style).join(' ')}" style="${esc(vars)}">${first}</div>`;
}

/** Measures and paginates a CV; returns the HTML of each A4 page. */
function layoutPages(cv, measureEl) {
  applyStyle(measureEl, cv.style);
  const blocks = buildBlocks(cv);
  const heights = measure(measureEl, blocks);
  const available = (PAGE_HEIGHT_MM - 2 * cv.style.margin) * MM_TO_PX - 1;
  return paginate(blocks, heights, available).map((page) =>
    `<article class="page"><div class="page-body">${page.map((i) => blocks[i].html).join('')}</div></article>`);
}

const styleModifiers = (style) => [
  `cv--${style.layout}`,
  ...(style.subtitleStyle && style.subtitleStyle !== 'auto' ? [`cv--subtitle-${style.subtitleStyle}`] : []),
];

const styleVars = (style) => ({
  '--cv-font': fontStack(style.font),
  '--cv-size': `${style.fontSize}pt`,
  '--cv-lh': String(style.lineHeight),
  '--cv-margin': `${style.margin}mm`,
  '--cv-accent': style.accent,
});

function applyStyle(el, style) {
  el.classList.remove(...[...el.classList].filter((c) => c.startsWith('cv--')));
  el.classList.add(...styleModifiers(style));
  for (const [key, value] of Object.entries(styleVars(style))) el.style.setProperty(key, value);
}

/** Returns the vertical space each block occupies in normal flow, in px. */
function measure(measureEl, blocks) {
  measureEl.innerHTML = `<div class="page page--measure"><div class="page-body">${blocks.map((b) => b.html).join('')}</div></div>`;
  const body = measureEl.querySelector('.page-body');
  const els = [...body.children];
  const tops = els.map((el, i) => (i === 0 ? 0 : el.offsetTop));
  tops.push(body.offsetHeight);
  return els.map((_, i) => tops[i + 1] - tops[i]);
}

/**
 * Greedy packing. A block flagged `keepWithNext` (a heading, or an entry title
 * followed by bullets) moves to the next page together with its follower.
 * @returns {number[][]} block indices per page
 */
function paginate(blocks, heights, available) {
  const pages = [[]];
  let used = 0;
  blocks.forEach((block, i) => {
    let chain = heights[i];
    for (let j = i; blocks[j].keepWithNext && j + 1 < blocks.length; j++) chain += heights[j + 1];
    if (used + chain > available && pages.at(-1).length) {
      pages.push([]);
      used = 0;
    }
    pages.at(-1).push(i);
    used += heights[i];
  });
  return pages;
}

// ---------------------------------------------------------------------------
// Block builders
// ---------------------------------------------------------------------------

function buildBlocks(cv) {
  const layout = cv.style.layout === 'academic' ? academic : twoColumn;
  const sections = cv.sections.filter((s) => !s.hidden && hasContent(s));
  return [layout.header(cv.personal), ...sections.flatMap((s) => layout.section(s))];
}

/** Non-empty bullets, each with its line number in the editor's textarea. */
const bulletsOf = (entry) => entry.bullets
  .map((text, line) => ({ text: text.trim(), line }))
  .filter((b) => b.text);
const isEmptyEntry = (e) => !e.title.trim() && !e.subtitle.trim() && !dateRange(e) && !bulletsOf(e).length;
/** The entries a section shows: only its type's fields, and none that are empty. */
const shownEntries = (s) => s.entries.map((e) => visibleEntry(e, s)).filter((e) => !isEmptyEntry(e));
const hasContent = (s) => (s.kind === 'text' ? s.content.trim() : shownEntries(s).length > 0);

/*
 * Click-to-edit targets. Every clickable piece of the preview carries a
 * data-goto attribute naming the editor field it came from:
 *   personal:<key>
 *   section:<sectionId>:<title|content>
 *   entry:<sectionId>:<entryId>:<title|subtitle|start|bullets>[:<line>]
 */
const goto = (...parts) => `data-goto="${esc(parts.join(':'))}"`;
const entryGoto = (s, e) => (field, line) => goto('entry', s.id, e.id, field, ...(line === undefined ? [] : [line]));

const paragraphs = (text) => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  .map((p) => `<p>${md(p).replace(/\n/g, '<br>')}</p>`).join('');

function withProtocol(url) {
  return /^[a-z]+:/i.test(url) ? url : `https://${url}`;
}

function contactItems(p) {
  const strip = (url) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  const website = p.website.trim();
  return [
    p.email && { key: 'email', icon: 'mail', text: p.email, href: `mailto:${p.email.trim()}` },
    p.phone && { key: 'phone', icon: 'phone', text: p.phone, href: `tel:${p.phone.replace(/[^\d+]/g, '')}` },
    p.location && { key: 'location', icon: 'home', text: p.location },
    p.country && { key: 'country', icon: 'flag', text: p.country },
    p.linkedin && { key: 'linkedin', icon: 'linkedin', text: strip(p.linkedin), href: withProtocol(p.linkedin.trim()) },
    website && { key: 'website', icon: /github\.com/i.test(website) ? 'github' : 'globe', text: strip(website), href: withProtocol(website) },
  ].filter((item) => item && item.text.trim());
}

const contactHtml = (item, withIcon) => {
  const text = esc(item.text.trim());
  const body = item.href ? `<a href="${esc(item.href)}">${text}</a>` : text;
  return `<li ${goto('personal', item.key)}>${withIcon ? icon(item.icon, 'cv-icon') : ''}${body}</li>`;
};

const header = (p, withIcons) => `
  <header class="block cv-header">
    <h1 class="cv-name" ${goto('personal', 'name')}>${esc(p.name) || 'Your Name'}</h1>
    ${p.headline.trim() ? `<p class="cv-headline" ${goto('personal', 'headline')}>${esc(p.headline)}</p>` : ''}
    <ul class="cv-contact">${contactItems(p).map((i) => contactHtml(i, withIcons)).join('')}</ul>
  </header>`;

const sectionTitle = (s) => `<h2 ${goto('section', s.id, 'title')}>${esc(s.title)}</h2>`;
const sectionText = (s, cls) => `<div class="${cls}" ${goto('section', s.id, 'content')}>${paragraphs(s.content)}</div>`;

/** Two columns: section titles and dates on the left, content on the right. */
const twoColumn = {
  header: (p) => ({ html: header(p, true) }),

  section(s) {
    const row = (cls, left, right, attrs = '') =>
      `<div class="block row ${cls}" ${attrs}><div class="col-left">${left}</div><div class="col-right">${right}</div></div>`;

    if (s.kind === 'text') {
      return [{ html: row('sec-head', sectionTitle(s), sectionText(s, 'sec-text')) }];
    }

    const blocks = [{ html: row('sec-head', sectionTitle(s), ''), keepWithNext: true }];
    const compact = isCompact(s);
    shownEntries(s).forEach((e, index) => {
      const at = entryGoto(s, e);
      const first = index === 0 ? ' is-first' : '';
      const date = dateRange(e) ? `<span class="cv-date" ${at('start')}>${esc(dateRange(e))}</span>` : '';
      const bullets = bulletsOf(e);

      if (compact) {
        blocks.push({ html: row(`entry entry--compact${first}`, date,
          `<span class="marker"></span><p>${compactLine(e, at)}</p>${bulletList(bullets, at)}`, at('title')) });
        return;
      }
      blocks.push({
        html: row(`entry${first}`, date, `<span class="marker"></span>
          ${e.title.trim() ? `<div class="cv-title" ${at('title')}>${md(e.title)}</div>` : ''}
          ${e.subtitle.trim() ? `<div class="cv-subtitle" ${at('subtitle')}>${md(e.subtitle)}</div>` : ''}`, at('title')),
        keepWithNext: bullets.length > 0,
      });
      bullets.forEach((b) => blocks.push({
        html: row('bullet', '', `<ul><li ${at('bullets', b.line)}>${md(b.text)}</li></ul>`),
      }));
    });
    return blocks;
  },
};

/** Single column, centred header, ruled section headings, dates on the right. */
const academic = {
  header: (p) => ({ html: header(p, false) }),

  section(s) {
    const heading = { html: `<div class="block sec-head">${sectionTitle(s)}</div>`, keepWithNext: true };

    if (s.kind === 'text') {
      return [heading, { html: sectionText(s, 'block sec-text is-first') }];
    }

    const blocks = [heading];
    const compact = isCompact(s);
    shownEntries(s).forEach((e, index) => {
      const at = entryGoto(s, e);
      const first = index === 0 ? ' is-first' : '';
      const date = dateRange(e) ? `<span class="cv-date" ${at('start')}>${esc(dateRange(e))}</span>` : '';
      const bullets = bulletsOf(e);

      if (compact) {
        blocks.push({ html: `<div class="block entry entry--compact${first}" ${at('title')}>
          <div class="entry-line"><p>${compactLine(e, at)}</p>${date}</div>${bulletList(bullets, at)}</div>` });
        return;
      }
      blocks.push({
        html: `<div class="block entry${first}" ${at('title')}>
          <div class="entry-line"><div class="cv-title" ${at('title')}>${md(e.title)}</div>${date}</div>
          ${e.subtitle.trim() ? `<div class="cv-subtitle" ${at('subtitle')}>${md(e.subtitle)}</div>` : ''}
        </div>`,
        keepWithNext: bullets.length > 0,
      });
      bullets.forEach((b) => blocks.push({
        html: `<div class="block bullet"><ul><li ${at('bullets', b.line)}>${md(b.text)}</li></ul></div>`,
      }));
    });
    return blocks;
  },
};

function compactLine(e, at) {
  const title = e.title.trim() ? `<strong ${at('title')}>${md(e.title)}</strong>` : '';
  const subtitle = e.subtitle.trim() ? `<span ${at('subtitle')}>${md(e.subtitle)}</span>` : '';
  return title && subtitle ? `${title}: ${subtitle}` : title || subtitle;
}

const bulletList = (bullets, at) => (bullets.length
  ? `<ul>${bullets.map((b) => `<li ${at('bullets', b.line)}>${md(b.text)}</li>`).join('')}</ul>`
  : '');
