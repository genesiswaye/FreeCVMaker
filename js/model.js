/**
 * CV data model: defaults, factories and validation.
 *
 * Shape:
 *   {
 *     version: 1,
 *     personal: { name, headline, email, phone, location, country, linkedin, website },
 *     sections: [{ id, title, kind: 'entries' | 'text', type, hidden, compact, content,
 *                  entries: [{ id, title, subtitle, start, end, bullets: string[] }] }],
 *     style: { layout, font, fontSize, lineHeight, margin, accent, subtitleStyle }
 *   }
 *
 * `type` (see sectionTypes.js) decides which entry fields a section shows.
 * Dates are "YYYY-MM", "present" or free text (see dates.js).
 */
import { uid, clamp } from './utils.js';
import { FONTS, DEFAULT_FONT } from './fonts.js';
import { SECTION_TYPES, DEFAULT_TYPE, inferType } from './sectionTypes.js';
import { parseDate } from './dates.js';

export const SCHEMA_VERSION = 1;

export const PERSONAL_FIELDS = [
  { key: 'name', label: 'Full name', wide: true },
  { key: 'headline', label: 'Headline', placeholder: 'Optional, e.g. Computer Engineering Graduate', wide: true },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'phone', label: 'Phone', type: 'tel' },
  { key: 'location', label: 'City / State' },
  { key: 'country', label: 'Country' },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'linkedin.com/in/…' },
  { key: 'website', label: 'Website or GitHub', placeholder: 'github.com/…' },
];

export const LAYOUTS = [
  { id: 'two-column', label: 'Two-column (dates left)' },
  { id: 'academic', label: 'Academic (one column)' },
];

/** How entry subtitles are set. 'auto' follows the layout (bold in two-column, italic in academic). */
export const SUBTITLE_STYLES = [
  { id: 'auto', label: 'Layout default' },
  { id: 'bold', label: 'Bold' },
  { id: 'regular', label: 'Regular' },
  { id: 'italic', label: 'Italic' },
];

export const STYLE_LIMITS = {
  fontSize: { min: 8, max: 14 },
  lineHeight: { min: 1, max: 2 },
  margin: { min: 8, max: 30 },
};

export const ACCENT_SWATCHES = ['#1f2937', '#353562', '#1e3a5f', '#2563eb', '#0f766e', '#7c2d12', '#6b21a8'];

export const DEFAULT_STYLE = {
  layout: 'two-column',
  font: DEFAULT_FONT,
  fontSize: 10,
  lineHeight: 1.3,
  margin: 14,
  accent: '#1e3a5f',
  subtitleStyle: 'auto',
};

/** Quick-add presets shown under the section list. */
export const SECTION_PRESETS = [
  { title: 'Profile', kind: 'text' },
  { title: 'Education', type: 'education' },
  { title: 'Work Experience', type: 'experience' },
  { title: 'Projects', type: 'projects' },
  { title: 'Skills', type: 'skills' },
  { title: 'Languages', type: 'languages' },
  { title: 'Certifications', type: 'certifications' },
  { title: 'Awards and Honours', type: 'awards' },
  { title: 'Publications', type: 'publications' },
  { title: 'Extracurricular Activities', type: 'activities' },
  { title: 'References', type: 'references' },
  { title: 'Hobbies', kind: 'text' },
  { title: 'Custom section', type: 'custom' },
];

export function createEntry(fields = {}) {
  return { id: uid(), title: '', subtitle: '', start: '', end: '', bullets: [], ...fields };
}

export function createSection({ title = 'New section', kind = 'entries', type = DEFAULT_TYPE, ...rest } = {}) {
  return { id: uid(), title, kind, type: kind === 'text' ? 'text' : type, hidden: false, compact: false, content: '', entries: [], ...rest };
}

export function createBlankCv() {
  return {
    version: SCHEMA_VERSION,
    personal: Object.fromEntries(PERSONAL_FIELDS.map((f) => [f.key, ''])),
    sections: [
      createSection({ title: 'Education', type: 'education', entries: [createEntry()] }),
      createSection({ title: 'Work Experience', type: 'experience', entries: [createEntry()] }),
      createSection({ title: 'Skills', type: 'skills', entries: [createEntry()] }),
    ],
    style: { ...DEFAULT_STYLE },
  };
}

/** A deep copy with new section and entry ids (for duplicating a CV). */
export function cloneCv(cv) {
  const copy = structuredClone(cv);
  copy.sections.forEach((s) => {
    delete s.id;
    s.entries.forEach((e) => { delete e.id; });
  });
  return normalizeCv(copy);
}

export const NOT_A_CV_FILE = 'This file can’t be imported. You can import a PDF, a Word document (.docx), or a backup copy downloaded from FreeCVMaker (File → Download backup copy).';

const str = (v) => (typeof v === 'string' ? v : '');

/**
 * Validates untrusted data (localStorage or an imported file) and returns a
 * complete, well-formed CV. Unknown fields are dropped and missing ones filled.
 * Throws if the data is not recognisably a CV.
 */
export function normalizeCv(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.sections)) {
    throw new Error(NOT_A_CV_FILE);
  }

  const seen = new Set();
  const freshId = (id) => {
    const value = typeof id === 'string' && id && !seen.has(id) ? id : uid();
    seen.add(value);
    return value;
  };

  const personalIn = raw.personal && typeof raw.personal === 'object' ? raw.personal : {};
  const personal = Object.fromEntries(PERSONAL_FIELDS.map((f) => [f.key, str(personalIn[f.key])]));

  const sections = raw.sections
    .filter((s) => s && typeof s === 'object')
    .map((s) => ({
      id: freshId(s.id),
      title: str(s.title),
      kind: s.kind === 'text' ? 'text' : 'entries',
      type: s.kind === 'text' ? 'text' : (s.type in SECTION_TYPES ? s.type : inferType(str(s.title))),
      hidden: Boolean(s.hidden),
      compact: Boolean(s.compact),
      content: str(s.content),
      entries: (Array.isArray(s.entries) ? s.entries : [])
        .filter((e) => e && typeof e === 'object')
        .map((e) => ({
          id: freshId(e.id),
          title: str(e.title),
          subtitle: str(e.subtitle),
          start: parseDate(str(e.start)),
          end: parseDate(str(e.end)),
          // One bullet per array item; stray line breaks become separate bullets.
          bullets: (Array.isArray(e.bullets) ? e.bullets.map(str) : str(e.bullets).split('\n'))
            .flatMap((b) => b.split('\n'))
            .map((b) => b.trim())
            .filter(Boolean),
        })),
    }));

  return { version: SCHEMA_VERSION, personal, sections, style: normalizeStyle(raw.style) };
}

function normalizeStyle(raw = {}) {
  const style = { ...DEFAULT_STYLE };
  if (!raw || typeof raw !== 'object') return style;
  if (LAYOUTS.some((l) => l.id === raw.layout)) style.layout = raw.layout;
  if (raw.font in FONTS) style.font = raw.font;
  if (SUBTITLE_STYLES.some((s) => s.id === raw.subtitleStyle)) style.subtitleStyle = raw.subtitleStyle;
  if (/^#[0-9a-f]{6}$/i.test(raw.accent)) style.accent = raw.accent;
  for (const [key, { min, max }] of Object.entries(STYLE_LIMITS)) {
    const n = Number(raw[key]);
    if (Number.isFinite(n)) style[key] = clamp(n, min, max);
  }
  return style;
}
