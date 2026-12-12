/**
 * Turns the lines of text read from a PDF or Word CV into FreeCVMaker's CV
 * shape. CVs come in every layout, so this is a best guess built from common
 * patterns:
 *
 *   - the name is the largest (or first) line; contact details follow it
 *   - section headings are known titles ("Education", "Work Experience", …),
 *     short ALL-CAPS lines, or Word heading styles
 *   - lines starting with a bullet symbol, or Word list items, are bullets
 *   - in PDFs, lines indented under an entry's title are bullets too (some PDFs
 *     draw bullet dots as shapes), and lines that wrap are joined back up
 *   - a line containing a date (range) starts or completes an entry
 *
 * Nothing is thrown away: text that doesn't fit a pattern lands in an entry's
 * title, subtitle or bullets, or in a text section, for the person to tidy up.
 *
 * Input lines: { segments: string[], segX?: number[], text, x?, right?, size?, bullet?, heading? }
 * (segX, x and right are PDF positions in points; Word lines don't have them)
 */
import { inferType } from './sectionTypes.js';

const BULLET = /^\s*[•●▪■◦○‣∙·▸►➢✓✔*\-–]\s*/;
const DOCUMENT_TITLE = /^(resume|résumé|curriculum vitae|cv)$/i;

const HEADING = new RegExp(`^(?:${[
  '(?:(?:professional|work|relevant|research|teaching|industry|volunteer|leadership|internship)\\s+)?(?:experience|experiences)',
  'employment(?: history)?', 'work history', 'career history', 'internships?', 'positions? (?:held|of responsibility)',
  'education(?:al background)?(?: (?:and|&) (?:training|qualifications))?', 'academic (?:background|qualifications|history)', 'qualifications',
  '(?:academic |personal |selected |key |relevant |other |research )?projects?',
  '(?:technical |key |core |professional |soft |computer )?skills(?: (?:and|&) (?:competencies|tools|abilities|interests|languages))?',
  '(?:core )?competencies', 'tools(?: (?:and|&) technologies)?', 'technologies',
  'languages?', 'certifications?(?: (?:and|&) (?:training|licen[cs]es|courses|awards))?', 'licen[cs]es(?: (?:and|&) certifications)?',
  'trainings?', '(?:relevant )?courses?(?:work)?', 'awards?(?: (?:and|&) (?:honou?rs|achievements|scholarships))?',
  'honou?rs(?: (?:and|&) awards)?', '(?:key )?achievements', 'scholarships', 'publications?', 'conferences?(?: (?:and|&) publications)?',
  'references?', 'referees', 'extra-?curricular(?: activities)?', 'activities', 'volunteer(?:ing| work)?', 'leadership(?: (?:and|&) activities)?',
  'memberships?', 'affiliations', 'interests', 'hobbies(?: (?:and|&) interests)?', '(?:professional |personal |career )?(?:profile|summary)',
  '(?:career )?objectives?', 'about(?: me)?', 'research interests?', 'personal (?:statement|details|information)', 'contact(?: details| information)?',
].join('|')})$`, 'i');

const TEXT_SECTION = /summary|profile|objective|about|statement|interest|hobbies/i;
const PERSONAL_SECTION = /^(personal (details|information)|contact( details| information)?)$/i;

const clean = (s) => s.replace(/\s+/g, ' ').replace(/^[\s|,;:–—-]+|[\s|,;:–—-]+$/g, '').trim();

// Dates -------------------------------------------------------------------
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const ONE_DATE = `(?:${MONTH},?\\s+\\d{4}|\\d{1,2}/\\d{4}|(?:spring|summer|autumn|fall|winter)\\s+\\d{4}|\\d{4})`;
const END_DATE = `(?:${ONE_DATE}|present|current|now|ongoing|to date|till date|date)`;
const DATE_RANGE = new RegExp(`(${ONE_DATE})\\s*(?:[-–—]+|\\bto\\b|\\buntil\\b)\\s*(${END_DATE})`, 'i');
// "Apr – Sep 2025": the year is written once, after the second month.
const SHARED_YEAR = new RegExp(`\\b(${MONTH})\\s*[-–—]\\s*(${MONTH})\\s+(\\d{4})\\b`, 'i');
const SINGLE_DATE = new RegExp(`\\b(${MONTH},?\\s+\\d{4}|\\d{1,2}/\\d{4})\\b`, 'i');
const YEAR_ONLY = /^\(?((?:19|20)\d{2})\)?$/;
const ONGOING = /^(present|current|ongoing|now)$/i;
const EXPECTED = new RegExp(`\\b(?:expected|anticipated|graduating)(?: in)?:?\\s+((?:${MONTH}\\s+)?\\d{4})\\b`, 'i');

const tidyDate = (s) => s.replace(/,/g, '').replace(/\.(?=\s)/, '').trim();

/** Reads a date from text: { start, end, match } or null. */
function findDate(text) {
  const shared = text.match(SHARED_YEAR);
  if (shared) return { start: `${tidyDate(shared[1])} ${shared[3]}`, end: `${tidyDate(shared[2])} ${shared[3]}`, match: shared[0] };
  const range = text.match(DATE_RANGE);
  if (range) return { start: tidyDate(range[1]), end: tidyDate(range[2]), match: range[0] };
  const expected = text.match(EXPECTED);
  if (expected) return { start: '', end: `Expected ${tidyDate(expected[1])}`, match: expected[0] };
  const single = text.match(SINGLE_DATE) ?? text.match(YEAR_ONLY);
  if (single) return { start: tidyDate(single[1]), end: '', match: single[0] };
  if (ONGOING.test(text.trim())) return { start: '', end: 'Present', match: text };
  return null;
}

/** True if the whole segment is a date, e.g. the date column of a two-column CV. */
function isDateSegment(segment) {
  const date = findDate(segment);
  return Boolean(date) && clean(segment.replace(date.match, '')).replace(/[()]/g, '') === '';
}

/** Takes the date out of a line: { start, end, rest: remaining segments }. */
function extractDate(segments) {
  const whole = segments.findIndex(isDateSegment);
  if (whole >= 0) {
    const { start, end } = findDate(segments[whole]);
    return { start, end, rest: segments.filter((_, i) => i !== whole) };
  }
  // A date inside the text, e.g. "Software Intern, Google — Jun 2023 – Aug 2023".
  for (let i = 0; i < segments.length; i += 1) {
    const date = findDate(segments[i]);
    if (date && (DATE_RANGE.test(date.match) || SHARED_YEAR.test(date.match) || SINGLE_DATE.test(date.match) || EXPECTED.test(date.match))) {
      const rest = [...segments];
      rest[i] = clean(segments[i].replace(date.match, ' ').replace(/\(\s*\)/g, ''));
      return { start: date.start, end: date.end, rest: rest.filter(Boolean) };
    }
  }
  return { start: '', end: '', rest: segments };
}

const hasDate = (line) => line.segments.some(isDateSegment)
  || DATE_RANGE.test(line.text) || SHARED_YEAR.test(line.text);

// Headings ----------------------------------------------------------------
const SMALL_WORDS = new Set(['and', 'of', 'the', 'in', 'for', 'to', 'a', 'an', 'on']);
const titleCase = (s) => s.toLowerCase().split(' ')
  .map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');

/** If the line starts with a section heading, returns { title, rest, restX }. */
function headingOf(line, ctx = {}) {
  if (line.bullet) return null;
  const first = clean(line.segments[0].replace(/:$/, ''));
  const isCaps = first === first.toUpperCase() && /[A-Z]{3}/.test(first);
  const title = isCaps ? titleCase(first) : first;
  // When a CV writes its headings in capitals, a lower-case "Personal Project" is not a heading.
  if (ctx.capsHeadings && !isCaps && !line.heading) return null;

  if (HEADING.test(first)) return { title, rest: line.segments.slice(1), restX: line.segX?.slice(1) };
  if (line.segments.length > 1) return null;
  const words = first.split(' ').length;
  if (line.heading && words <= 6 && !/[@\d]/.test(first)) return { title, rest: [] };
  if (isCaps && !/[@\d/|,]/.test(first) && first.length <= 50
    && (words <= 4 || (words <= 7 && HEADING.test(first.split(' ').slice(-1)[0])))) return { title, rest: [] };
  return null;
}

// Personal details --------------------------------------------------------
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const LINKEDIN = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/[^\s|,;]+/i;
const URL = /(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|io|dev|me|org|net|app|xyz|co|ai|tech|site|page|uk|ng|ca)(?:\/[^\s|,;]*)?/i;
const PHONE = /\+?\(?\d[\d\s().-]{6,}\d/;

const LABELS = [
  [/^(full )?name$/i, 'name'],
  [/^e-?mail( address)?$/i, 'email'],
  [/^(phone|mobile|tel(ephone)?)( number| no\.?)?$/i, 'phone'],
  [/^(home )?(address|location|city|residence)$/i, 'location'],
  [/^(nationality|country)$/i, 'country'],
  [/^linked-?in( profile)?$/i, 'linkedin'],
  [/^(website|github|portfolio)$/i, 'website'],
];

/** "Email: x" or "Email | x" rows. Returns true if the line was used. */
function readLabelledLine(line, personal) {
  let label; let value;
  if (line.segments.length >= 2) {
    label = line.segments[0];
    value = line.segments.slice(1).join(' ');
  } else {
    const colon = line.text.indexOf(':');
    if (colon < 1) return false;
    label = line.text.slice(0, colon);
    value = line.text.slice(colon + 1);
  }
  const key = LABELS.find(([pattern]) => pattern.test(clean(label.replace(/:$/, ''))))?.[1];
  if (!key) return false;
  if (!personal[key]) personal[key] = clean(value).replace(/^https?:\/\/(www\.)?/i, '');
  return true;
}

function readHeader(lines, personal) {
  const pieces = [];
  for (const line of lines) {
    if (readLabelledLine(line, personal)) continue;
    let rest = line.segments.join(' | ');
    for (const [key, pattern] of [['email', EMAIL], ['linkedin', LINKEDIN], ['website', URL], ['phone', PHONE]]) {
      const match = rest.match(pattern);
      if (match && !personal[key]) {
        personal[key] = match[0].replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
        rest = rest.replace(match[0], ' | ');
      }
    }
    // What's left: a headline (a phrase), an address, or location parts.
    const parts = rest.split(/\s*[|•·◆♦▪●]\s*|\s{3,}/).map(clean).filter((p) => p && /[a-z]/i.test(p));
    for (const part of parts) {
      const labelled = part.match(/^([a-z][a-z -]*?)\s*:\s*(.+)$/i);
      if (labelled && readLabelledLine({ segments: [labelled[1], labelled[2]], text: part }, personal)) continue;
      const commas = part.split(/\s*,\s*/).filter(Boolean);
      if (commas.length >= 3 || /\d/.test(part)) {
        const named = commas.filter((c) => /[a-z]{3}/i.test(c) && !/\d/.test(c)
          && !/\b(road|street|st|avenue|ave|close|crescent|lane|way|drive|off|estate|house|flat|block|plot)\b\.?/i.test(c));
        // A full address: keep the last two parts ("12 High Street, Leeds, West Yorkshire, UK" → West Yorkshire, UK).
        if (named.length === 1 && !personal.location) personal.location = named[0];
        if (named.length > 1 && !personal.country) personal.country = named[named.length - 1];
        if (named.length > 1 && !personal.location) personal.location = named[named.length - 2];
      } else if (commas.length === 1 && part.split(' ').length >= 3 && !personal.headline) {
        personal.headline = part;
      } else {
        pieces.push(...commas);
      }
    }
  }
  const places = pieces.filter((p) => p.split(' ').length <= 4 && !p.includes(':') && !/^(email|phone|tel|mobile|linkedin|github|website|portfolio|address)$/i.test(p));
  if (places.length && !personal.location) personal.location = places[0];
  if (places.length > 1 && !personal.country) personal.country = places[places.length - 1];
}

// Sections ----------------------------------------------------------------

/** Paragraph text for a text section. */
function textContent(lines, ctx) {
  const items = lines.flatMap((l) => l.segments);
  if (items.length > 1 && items.every((t) => t.split(' ').length <= 4 && !/[.!?]$/.test(t))) {
    return items.join(', '); // a list such as hobbies: "Chess, Reading, Hiking"
  }
  const paragraphs = [];
  let prev = null;
  for (const line of lines) {
    const continues = prev && !line.bullet && !prev.bullet && ctx.source === 'pdf' && isFull(prev, ctx);
    if (continues) paragraphs[paragraphs.length - 1] += ` ${line.text}`;
    else paragraphs.push(line.bullet ? `• ${line.text}` : line.text);
    prev = line;
  }
  return paragraphs.join('\n\n');
}

/** Whether a PDF line runs (nearly) to the right margin, i.e. probably wraps onto the next. */
const isFull = (line, ctx) => line.right !== undefined && line.right >= ctx.maxRight - 0.15 * (ctx.maxRight - (line.x ?? 0));

/** Skills and languages: one "Name: details" line per entry. */
function compactEntries(lines, type) {
  const split = (text) => {
    const colon = text.indexOf(':');
    if (colon > 0 && colon < 50) return [clean(text.slice(0, colon)), clean(text.slice(colon + 1))];
    if (type === 'languages') {
      const m = text.match(/^(.+?)\s*(?:[-–—]\s*|\()(.+?)\)?$/);
      if (m) return [clean(m[1]), clean(m[2])];
    }
    return null;
  };
  const pairOf = (l) => (l.segments.length > 1
    ? [clean(l.segments[0].replace(/:$/, '')), clean(l.segments.slice(1).join(', '))]
    : split(l.text));
  const anyPairs = lines.some(pairOf);
  const entries = [];
  for (const line of lines) {
    const pair = pairOf(line);
    if (pair) entries.push({ title: pair[0], subtitle: pair[1] });
    else if (anyPairs && entries.length && !line.bullet) entries[entries.length - 1].subtitle += ` ${line.text}`; // wrapped line
    else entries.push(type === 'languages' ? { title: line.text, subtitle: '' } : { title: '', subtitle: line.text });
  }
  return entries;
}

/**
 * In PDFs whose bullet dots aren't text, bullets are recognised by being
 * indented under the entry titles. Wrapped lines of such bullets are joined.
 */
function markIndentedBullets(lines, ctx) {
  if (ctx.source !== 'pdf') return lines;
  const contentX = (l) => {
    if (!l.segX) return l.x;
    const i = l.segments.findIndex((s) => !isDateSegment(s));
    return i >= 0 ? l.segX[i] : l.x;
  };
  const plain = lines.filter((l) => !l.bullet && l.segX);
  if (!plain.length) return lines;
  // The titles' x: the leftmost position used by at least two lines (a lone label further left doesn't count).
  const counts = new Map();
  plain.forEach((l) => { const x = Math.round(contentX(l)); counts.set(x, (counts.get(x) ?? 0) + 1); });
  const repeated = [...counts].filter(([, n]) => n >= 2).map(([x]) => x);
  const base = repeated.length ? Math.min(...repeated) : Math.min(...counts.keys());

  const out = [];
  for (const line of lines) {
    const x = contentX(line);
    const prev = out[out.length - 1];
    if (line.bullet || !line.segX || x <= base + 6 || hasDate(line)) {
      // A title or paragraph that wrapped onto this line.
      const wrapped = prev && !prev.bullet && !line.bullet && line.segX && prev.segX && !hasDate(line)
        && Math.abs(contentX(prev) - x) < 2 && isFull(prev, ctx) && !line.text.includes(' | ')
        && (/^[a-z(]/.test(line.text) || /(,|&|:|–|-|\b(and|or|of|for|the|to|in|with|a|an|on|at|by))$/i.test(prev.text) || line.text.split(' ').length <= 2);
      if (wrapped) {
        const joined = `${prev.text} ${line.text}`;
        const dateSegs = prev.segments.filter(isDateSegment);
        prev.segments = [...dateSegs, joined.replace(dateSegs.join(' '), '').trim()];
        prev.segX = [...prev.segX.slice(0, dateSegs.length), x];
        prev.text = joined;
        prev.right = line.right;
        continue;
      }
      out.push(x < base - 20 && !line.bullet && !hasDate(line) ? { ...line, label: true } : line);
      continue;
    }
    const sameBullet = prev?.indentedX !== undefined && Math.abs(prev.indentedX - x) < 3
      && (/^[a-z(]/.test(line.text) || (isFull(prev, ctx) && !(/[.!?]$/.test(prev.text) && /^[A-Z]/.test(line.text))));
    if (sameBullet) {
      prev.text = `${prev.text} ${line.text}`;
      prev.segments = [prev.text];
      prev.right = line.right;
    } else {
      out.push({ ...line, bullet: true, indentedX: x });
    }
  }
  return out;
}

/** Entries with title, subtitle, dates and bullets. */
function fullEntries(lines, type) {
  const entries = [];
  let current = null;
  const start = () => { current = { title: '', subtitle: '', start: '', end: '', bullets: [] }; entries.push(current); };
  // A list with one item per bullet: certificates or awards, or roles written
  // as "Role, Organisation (dates) — what you did".
  const allBullets = lines.every((l) => l.bullet);
  const onePerLine = allBullets && ((type === 'certifications' || type === 'awards')
    || lines.filter(hasDate).length * 2 >= lines.length);

  for (const line of lines) {
    if (line.bullet && !onePerLine) {
      if (!current) start();
      current.bullets.push(line.text);
      continue;
    }
    const { start: from, end: to, rest } = extractDate(line.segments);
    const text = clean(rest.join(', '));
    const dated = Boolean(from || to);
    if (onePerLine || line.label || !current || current.closed || current.bullets.length
      || (dated && (current.start || current.end)) || (dated && text && current.title && current.subtitle)) start();
    if (onePerLine && type !== 'certifications' && type !== 'awards') {
      const [main, ...details] = text.split(/\s+[—–]\s+|\s+-\s+/);
      const comma = main.indexOf(', ');
      current.title = comma > 0 ? main.slice(0, comma) : main;
      current.subtitle = comma > 0 ? main.slice(comma + 2) : '';
      if (details.length) current.bullets.push(details.join(' – ').replace(/^./, (c) => c.toUpperCase()));
      current.start = from; current.end = to;
      continue;
    }
    if ((from || to) && !current.start && !current.end) { current.start = from; current.end = to; }
    if (line.label) current.closed = true; // e.g. a group label in the date column of a two-column CV
    if (!text) continue;
    if (!current.title) {
      const [title, ...more] = text.split(/\s+\|\s+/);
      current.title = title;
      if (more.length) current.subtitle = more.join(' | ');
    } else if (!current.subtitle) {
      current.subtitle = text;
    } else {
      current.bullets.push(text);
    }
  }
  return entries.map(({ closed, ...e }) => e);
}

function buildSection(title, lines, ctx) {
  let type = inferType(title);
  const structured = lines.some((l) => l.bullet || hasDate(l));
  if (type === 'custom' && (TEXT_SECTION.test(title) || !structured)) {
    return { title, kind: 'text', content: textContent(lines, ctx) };
  }
  if (type === 'skills' || type === 'languages') {
    return { title, type, entries: compactEntries(lines, type) };
  }
  const entries = fullEntries(markIndentedBullets(lines, ctx), type);
  // Certificates with descriptions need bullet points, which the Certifications type doesn't have.
  if (type === 'certifications' && entries.some((e) => e.bullets.length || e.end)) type = 'custom';
  return { title, type, compact: type === 'certifications' && entries.every((e) => !e.subtitle), entries };
}

// Main ----------------------------------------------------------------------

/** Joins the wrapped lines of a PDF bullet (one with a bullet symbol) back into one line. */
function joinWrappedBullets(lines) {
  const out = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    const wrapped = prev?.glyph && !line.bullet && line.x !== undefined
      && line.x > prev.x + 2 && line.x < prev.x + 25 && !headingOf(line) && !hasDate(line);
    if (wrapped) {
      prev.text = `${prev.text} ${line.text}`;
      prev.segments = [prev.text];
      prev.right = line.right;
    } else {
      out.push(line);
    }
  }
  return out;
}

function prepare(line) {
  const segments = [...line.segments];
  const segX = line.segX ? [...line.segX] : null;
  let glyph = false;
  if (BULLET.test(segments[0])) {
    const stripped = segments[0].replace(BULLET, '');
    if (stripped) {
      segments[0] = stripped;
      glyph = true;
    } else if (segments.length > 1) {
      segments.shift(); // the bullet symbol was its own segment
      segX?.shift();
      glyph = true;
    }
  }
  // Light tidy only: a trailing comma or colon shows that a line continues on the next.
  const tidy = (t) => t.replace(/\s+/g, ' ').replace(/^[\s|,;]+|[\s|;]+$/g, '').trim();
  const kept = segments.map((t, i) => [tidy(t), segX?.[i]]).filter(([t]) => t);
  return {
    ...line,
    segments: kept.map(([s]) => s),
    segX: segX ? kept.map(([, x]) => x) : undefined,
    text: kept.map(([s]) => s).join(' '),
    bullet: Boolean(line.bullet || glyph),
    glyph,
  };
}

export function linesToCv(rawLines, source) {
  let lines = rawLines.map(prepare)
    .filter((l) => l.segments.length && !/^(page\s*)?\d+(\s*(of|\/)\s*\d+)?$/i.test(l.text));
  lines = joinWrappedBullets(lines);
  const ctx = { source, maxRight: Math.max(0, ...lines.map((l) => l.right ?? 0)) };

  // The name: the largest line near the top, before any heading ("Resume" and "CV" don't count).
  const top = [];
  for (const line of lines.slice(0, 4)) {
    if (HEADING.test(clean(line.segments[0].replace(/:$/, '')))) break;
    if (!DOCUMENT_TITLE.test(line.text)) top.push(line);
  }
  const sized = top.filter((l) => l.size);
  const nameLine = sized.length ? sized.reduce((a, b) => (b.size > a.size + 0.5 ? b : a)) : top[0];
  const nameIndex = lines.indexOf(nameLine);
  const candidates = lines.filter((l, i) => i > nameIndex && headingOf(l));
  const caps = candidates.filter((l) => l.segments[0] === l.segments[0].toUpperCase()).length;
  ctx.capsHeadings = caps >= 2 && caps > (candidates.length - caps);
  const firstHeading = lines.findIndex((l, i) => i > nameIndex && headingOf(l, ctx));
  const headerEnd = firstHeading < 0 ? Math.min(lines.length, nameIndex + 4) : firstHeading;

  const rawName = nameLine ? clean(nameLine.segments[0]) : '';
  const personal = { name: rawName === rawName.toUpperCase() ? titleCase(rawName) : rawName };
  const headerLines = lines.slice(0, headerEnd).filter((l) => l !== nameLine && !DOCUMENT_TITLE.test(l.text));
  if (nameLine && nameLine.segments.length > 1) headerLines.unshift({ ...nameLine, segments: nameLine.segments.slice(1) });

  // A paragraph before the first heading (sentences, not contact details) is an unlabelled summary.
  const isSentence = (l) => l.text.split(/\s+/).filter((w) => /^[a-z]{3,}[,.;:]?$/.test(w)).length >= 5;
  const intro = headerLines.filter(isSentence);
  readHeader(headerLines.filter((l) => !intro.includes(l)), personal);

  const sections = [];
  if (intro.length) sections.push({ title: 'Profile', kind: 'text', content: textContent(intro, ctx) });

  let current = null;
  for (const line of lines.slice(headerEnd)) {
    const heading = headingOf(line, ctx);
    if (heading) {
      // A heading that wrapped in a narrow column ("Personal &" / "Projects").
      const before = current?.lines[current.lines.length - 1];
      if (before && line.segments.length === 1 && before.segments.length === 1 && line.x !== undefined
        && Math.abs(before.x - line.x) < 2 && !before.bullet && !hasDate(before) && before.text.split(' ').length <= 4) {
        current.lines.pop();
        heading.title = `${before.text} ${heading.title}`;
      }
      current = { title: heading.title, lines: [] };
      sections.push(current);
      if (heading.rest.length) {
        current.lines.push({ ...line, segments: heading.rest, segX: heading.restX, text: heading.rest.join(' '), x: heading.restX?.[0] ?? line.x });
      }
    } else {
      if (!current) { current = { title: 'Other', lines: [] }; sections.push(current); }
      current.lines.push(line);
    }
  }

  const built = [];
  for (const section of sections) {
    if (!section.lines) { built.push(section); continue; }
    // "Personal details" / "Contact" sections fill in the personal details.
    const lines = PERSONAL_SECTION.test(section.title)
      ? section.lines.filter((l) => !readLabelledLine(l, personal))
      : section.lines;
    if (PERSONAL_SECTION.test(section.title)) readHeader(lines.filter((l) => !isSentence(l)), personal);
    const remaining = PERSONAL_SECTION.test(section.title) ? lines.filter(isSentence) : lines;
    if (remaining.length) built.push(buildSection(section.title, remaining, ctx));
  }

  return {
    personal,
    sections: built.filter((s) => (s.kind === 'text' ? s.content : s.entries.length)),
  };
}
