/**
 * The left-hand form. Rendering is plain template strings; all interaction is
 * handled by delegated listeners on the editor root, so the DOM can be rebuilt
 * freely after structural changes. Typing never rebuilds the DOM.
 */
import { PERSONAL_FIELDS, SECTION_PRESETS, createEntry, createSection } from './model.js';
import { SECTION_TYPES, typeOf, visibleEntry } from './sectionTypes.js';
import { PRESENT, isMonthValue, dateRange, parseDate } from './dates.js';
import { enableSorting } from './dnd.js';
import { escapeHtml as esc, autosize } from './utils.js';
import { icon } from './icons.js';

const FORMAT_HINT = 'You can use **bold**, *italic* and [link](https://example.com).';

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

export function renderEditor(root, cv, ui) {
  root.innerHTML = `
    ${personalCard(cv.personal, ui.open.has('personal'))}
    <div class="section-list">
      ${cv.sections.map((s) => sectionCard(s, ui)).join('')}
    </div>
    ${addSectionPanel(cv)}
  `;
  root.querySelectorAll('.card-body:not([hidden]) textarea, .entry-body:not([hidden]) textarea').forEach(autosize);
}

const field = ({ label, attrs, value = '', type = 'text', placeholder = '', wide = false, list = '' }) => `
  <label class="field${wide ? ' field--wide' : ''}">
    <span class="field-label">${esc(label)}</span>
    <input type="${type}" ${attrs} value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off"${list ? ` list="${list}"` : ''}>
  </label>`;

const toggleButton = (id, open, label) => `
  <button type="button" class="icon-btn toggle-btn" data-action="toggle" data-target="${id}"
    aria-expanded="${open}" aria-label="${open ? 'Collapse' : 'Expand'} ${esc(label)}">${icon('chevron')}</button>`;

const dragHandle = (label) => `
  <button type="button" class="icon-btn drag-handle" data-drag
    aria-label="Reorder ${esc(label)}" title="Drag to reorder (or focus and press ↑ / ↓)">${icon('grip')}</button>`;

function personalCard(personal, open) {
  return `
  <section class="card" data-card="personal">
    <header class="card-head">
      <h2 class="card-title"><button type="button" class="card-title-btn" data-action="toggle" data-target="personal">Personal details</button></h2>
      ${toggleButton('personal', open, 'personal details')}
    </header>
    <div class="card-body" id="body-personal" ${open ? '' : 'hidden'}>
      <div class="field-grid">
        ${PERSONAL_FIELDS.map((f) => field({
          label: f.label, type: f.type, placeholder: f.placeholder, wide: f.wide,
          attrs: `data-personal="${f.key}"`, value: personal[f.key],
        })).join('')}
      </div>
    </div>
  </section>`;
}

function sectionCard(section, ui) {
  const open = ui.open.has(section.id);
  const name = section.title || 'Untitled section';
  return `
  <section class="card section-card${section.hidden ? ' is-hidden' : ''}" data-sortable="section" data-id="${section.id}">
    <header class="card-head">
      ${dragHandle(`section ${name}`)}
      <input class="card-title-input" data-section-field="title" value="${esc(section.title)}"
        aria-label="Section title" placeholder="Section title">
      <div class="card-actions">
        <button type="button" class="icon-btn" data-action="toggle-hidden"
          title="${section.hidden ? 'Show on CV' : 'Hide from CV'}" aria-pressed="${section.hidden}"
          aria-label="${section.hidden ? 'Show' : 'Hide'} section ${esc(name)}">${icon(section.hidden ? 'eyeOff' : 'eye')}</button>
        <button type="button" class="icon-btn" data-action="delete-section"
          title="Delete section" aria-label="Delete section ${esc(name)}">${icon('trash')}</button>
        ${toggleButton(section.id, open, name)}
      </div>
    </header>
    <div class="card-body" id="body-${section.id}" ${open ? '' : 'hidden'}>
      ${section.kind === 'text' ? textSectionBody(section) : entriesSectionBody(section, ui)}
    </div>
  </section>`;
}

function textSectionBody(section) {
  return `
    <label class="field field--wide">
      <span class="field-label">Description</span>
      <textarea data-section-field="content" rows="3">${esc(section.content)}</textarea>
      <span class="field-hint">Leave a blank line between paragraphs. ${FORMAT_HINT}</span>
    </label>`;
}

function entriesSectionBody(section, ui) {
  const type = typeOf(section);
  return `
    <div class="section-settings">
      <label class="inline-field">
        <span>Section type</span>
        <select data-section-field="type">
          ${Object.entries(SECTION_TYPES).map(([id, t]) =>
            `<option value="${id}"${id === section.type ? ' selected' : ''}>${esc(t.label)}</option>`).join('')}
        </select>
      </label>
      ${type.compact === 'optional' ? `
        <label class="check">
          <input type="checkbox" data-section-field="compact" ${section.compact ? 'checked' : ''}>
          <span>Show each ${esc(type.item)} on one line</span>
        </label>` : ''}
    </div>
    <ol class="entry-list" data-section-id="${section.id}">
      ${section.entries.map((e) => entryItem(e, section, ui.open.has(e.id))).join('')}
    </ol>
    <button type="button" class="btn btn-add" data-action="add-entry">${icon('plus')} Add ${esc(type.item)}</button>`;
}

/** Second line of a collapsed entry: its dates, or its subtitle when the type has no dates. */
const entrySummary = (entry, section) => {
  const shown = visibleEntry(entry, section);
  return dateRange(shown) || shown.subtitle;
};

function entryItem(entry, section, open) {
  const { fields, item } = typeOf(section);
  const name = entry.title || `Untitled ${item}`;
  const listId = `suggest-${entry.id}`;
  const text = (key, wide = true) => fields[key] && field({
    label: fields[key].label, placeholder: fields[key].placeholder, wide,
    attrs: `data-entry-field="${key}"`, value: entry[key],
    list: fields[key].suggestions ? listId : '',
  });
  const suggestions = Object.values(fields).find((f) => f.suggestions)?.suggestions;

  return `
  <li class="entry-item" data-sortable="entry" data-id="${entry.id}">
    <div class="entry-head">
      ${dragHandle(`${item} ${name}`)}
      <button type="button" class="entry-summary" data-action="toggle" data-target="${entry.id}" aria-expanded="${open}">
        <span class="entry-summary-title" data-summary="title">${esc(name)}</span>
        <span class="entry-summary-dates" data-summary="dates">${esc(entrySummary(entry, section))}</span>
      </button>
      <button type="button" class="icon-btn" data-action="duplicate-entry" title="Duplicate" aria-label="Duplicate ${esc(item)} ${esc(name)}">${icon('copy')}</button>
      <button type="button" class="icon-btn" data-action="delete-entry" title="Delete" aria-label="Delete ${esc(item)} ${esc(name)}">${icon('trash')}</button>
      ${toggleButton(entry.id, open, name)}
    </div>
    <div class="entry-body" id="body-${entry.id}" ${open ? '' : 'hidden'}>
      <div class="field-grid">
        ${text('title') || ''}
        ${text('subtitle') || ''}
        ${fields.start ? dateField(entry, 'start', fields.start) : ''}
        ${fields.end ? dateField(entry, 'end', fields.end) : ''}
        ${fields.bullets ? bulletsField(entry, fields.bullets) : ''}
      </div>
      ${suggestions ? `<datalist id="${listId}">${suggestions.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>` : ''}
    </div>
  </li>`;
}

/**
 * A month picker (calendar). Values the picker can't show, such as free text
 * like "Summer 2023", appear in a text box with a link back to the calendar.
 */
function dateField(entry, key, def) {
  const value = entry[key];
  const present = value === PRESENT;
  const usePicker = !value || present || isMonthValue(value);
  const input = usePicker
    ? `<input type="month" data-entry-field="${key}" value="${present ? '' : esc(value)}"
         aria-label="${esc(def.label)}"${present ? ' disabled' : ''}>`
    : `<input type="text" data-entry-field="${key}" value="${esc(value)}" aria-label="${esc(def.label)}">
       <button type="button" class="btn-link" data-action="use-calendar" data-field="${key}">Pick from calendar instead</button>`;
  return `
    <div class="field">
      <span class="field-label" aria-hidden="true">${esc(def.label)}</span>
      ${input}
      ${def.present ? `
        <label class="check check--tight">
          <input type="checkbox" data-present ${present ? 'checked' : ''}>
          <span>Present (still ongoing)</span>
        </label>` : ''}
    </div>`;
}

/** One box per bullet point, reorderable, with an "Add bullet point" link. */
function bulletsField(entry, def) {
  const items = entry.bullets.map((text, i) => `
    <li class="bullet-item" data-sortable="bullet" data-id="b${i}">
      ${dragHandle(`bullet point ${i + 1}`)}
      <textarea rows="1" data-bullet="${i}" placeholder="${esc(def.placeholder)}"
        aria-label="${esc(def.label)}, point ${i + 1}">${esc(text)}</textarea>
      <button type="button" class="icon-btn" data-action="delete-bullet" data-index="${i}"
        title="Remove bullet point" aria-label="Remove bullet point ${i + 1}">${icon('trash')}</button>
    </li>`).join('');
  return `
    <div class="field field--wide">
      <span class="field-label">${esc(def.label)}</span>
      ${items ? `<ol class="bullet-list">${items}</ol>` : ''}
      <button type="button" class="btn-link" data-action="add-bullet">${icon('plus')} Add bullet point</button>
      ${entry.bullets.length ? `<span class="field-hint">Press Enter to start a new bullet point. ${FORMAT_HINT}</span>` : ''}
    </div>`;
}

/**
 * A preset is offered only while the CV has no section like it: none of the
 * same type, or for text sections none with the same title. "Custom section"
 * is always offered, so any number of extra sections can be added.
 */
function presetInUse(preset, cv) {
  if (preset.type === 'custom') return false;
  const sameTitle = (s) => s.title.trim().toLowerCase() === preset.title.toLowerCase();
  return cv.sections.some((s) => (preset.kind === 'text' ? sameTitle(s) : s.type === preset.type));
}

function addSectionPanel(cv) {
  return `
  <div class="add-section">
    <h2 class="add-section-title">Add a section</h2>
    <div class="chips">
      ${SECTION_PRESETS.map((p, i) => (presetInUse(p, cv) ? '' : `
        <button type="button" class="chip" data-action="add-section" data-preset="${i}">${icon('plus')} ${esc(p.title)}</button>`)).join('')}
    </div>
  </div>`;
}

// ---------------------------------------------------------------------------
// Interaction
// ---------------------------------------------------------------------------

/**
 * Wires up the editor once. After every structural change the caller
 * re-renders; `afterRender` then restores focus to whatever we asked for.
 */
export function bindEditor(root, scroller, store, ui) {
  let pending = null;
  /** Focus `selector` after the next render; `caret` is a position or 'end'. */
  const focusLater = (selector, caret) => { pending = { selector, caret }; };

  const ctx = (target) => {
    const sectionEl = target.closest('[data-sortable="section"]');
    const entryEl = target.closest('[data-sortable="entry"]');
    const section = sectionEl && store.get().sections.find((s) => s.id === sectionEl.dataset.id);
    const entry = section && entryEl && section.entries.find((e) => e.id === entryEl.dataset.id);
    return { sectionEl, entryEl, section, entry };
  };

  /** Applies `mutate` to the live copy of an entry. */
  const updateEntry = (section, entry, mutate, options) => store.update((cv) => {
    mutate(findSection(cv, section.id).entries.find((e) => e.id === entry.id));
  }, options);

  const bulletSelector = (entry, index) => `[data-id="${entry.id}"] [data-bullet="${index}"]`;

  root.addEventListener('input', (event) => {
    const t = event.target;
    if (t.tagName === 'TEXTAREA') autosize(t);

    if (t.dataset.personal) {
      const key = t.dataset.personal;
      store.update((cv) => { cv.personal[key] = t.value; }, { mergeKey: `personal.${key}` });
      return;
    }

    const { sectionEl, entryEl, section, entry } = ctx(t);
    if (t.dataset.sectionField && section) {
      const key = t.dataset.sectionField;
      const value = t.type === 'checkbox' ? t.checked : t.value;
      if (key === 'type') focusLater(`[data-id="${section.id}"] [data-section-field="type"]`);
      store.update((cv) => { findSection(cv, section.id)[key] = value; },
        { mergeKey: `section.${section.id}.${key}`, structural: key === 'type' });
      if (key === 'title') updateHandleLabels(sectionEl, value || 'Untitled section', 'section');
      return;
    }

    if (!entry) return;

    if (t.dataset.bullet !== undefined) {
      const index = Number(t.dataset.bullet);
      const text = t.value.replace(/\n/g, ' ');
      updateEntry(section, entry, (e) => { e.bullets[index] = text; }, { mergeKey: `bullet.${entry.id}.${index}` });
      return;
    }

    if ('present' in t.dataset) {
      focusLater(`[data-id="${entry.id}"] [data-present]`);
      updateEntry(section, entry, (e) => { e.end = t.checked ? PRESENT : ''; }, { structural: true });
      return;
    }

    if (t.dataset.entryField) {
      const key = t.dataset.entryField;
      updateEntry(section, entry, (e) => { e[key] = t.value; }, { mergeKey: `entry.${entry.id}.${key}` });
      // Keep the collapsed summary line in sync without re-rendering.
      if (key === 'title') {
        entryEl.querySelector('[data-summary="title"]').textContent = t.value || `Untitled ${typeOf(section).item}`;
        updateHandleLabels(entryEl, t.value || 'Untitled entry', 'entry');
      }
      entryEl.querySelector('[data-summary="dates"]').textContent = entrySummary(ctx(t).entry, section);
    }
  });

  // Typed dates ("Sep 2024") are converted for the calendar when the box is left.
  root.addEventListener('change', (event) => {
    const t = event.target;
    const key = t.dataset.entryField;
    if (t.type !== 'text' || (key !== 'start' && key !== 'end')) return;
    const { section, entry } = ctx(t);
    const parsed = parseDate(t.value);
    if (!entry || parsed === t.value) return;
    updateEntry(section, entry, (e) => { e[key] = parsed; }, { structural: true });
  });

  root.addEventListener('keydown', (event) => {
    const t = event.target;
    if (t.dataset.bullet === undefined || event.isComposing) return;
    const { section, entry } = ctx(t);
    const index = Number(t.dataset.bullet);

    // Enter: split the bullet at the caret and continue in a new one.
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      const before = t.value.slice(0, t.selectionStart).trimEnd();
      const after = t.value.slice(t.selectionEnd).trimStart();
      focusLater(bulletSelector(entry, index + 1), 0);
      updateEntry(section, entry, (e) => { e.bullets.splice(index, 1, before, after); }, { structural: true });
    }

    // Backspace in an empty bullet: remove it and go back to the previous one.
    if (event.key === 'Backspace' && t.value === '') {
      event.preventDefault();
      focusLater(index > 0 ? bulletSelector(entry, index - 1) : `[data-id="${entry.id}"] [data-action="add-bullet"]`, 'end');
      updateEntry(section, entry, (e) => { e.bullets.splice(index, 1); }, { structural: true });
    }
  });

  // Pasting several lines into a bullet makes one bullet per line.
  root.addEventListener('paste', (event) => {
    const t = event.target;
    if (t.dataset.bullet === undefined) return;
    const pasted = event.clipboardData.getData('text');
    if (!/\n/.test(pasted.trim())) return;
    event.preventDefault();
    const lines = pasted.split(/\r?\n/).map((l) => l.replace(/^\s*[-•*▪◦·]\s*/, '').trim()).filter(Boolean);
    const { section, entry } = ctx(t);
    const index = Number(t.dataset.bullet);
    const before = t.value.slice(0, t.selectionStart);
    const after = t.value.slice(t.selectionEnd);
    const added = [...lines];
    added[0] = before + added[0];
    added[added.length - 1] += after;
    focusLater(bulletSelector(entry, index + added.length - 1), 'end');
    updateEntry(section, entry, (e) => { e.bullets.splice(index, 1, ...added); }, { structural: true });
  });

  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const { section, entry } = ctx(button);

    switch (button.dataset.action) {
      case 'toggle':
        toggleCard(root, ui, button.dataset.target);
        break;

      case 'add-entry': {
        const fresh = createEntry();
        ui.open.add(fresh.id);
        ui.open.add(section.id);
        ui.save();
        focusLater(`[data-id="${fresh.id}"] [data-entry-field="title"]`);
        store.update((cv) => findSection(cv, section.id).entries.push(fresh), { structural: true });
        break;
      }

      case 'duplicate-entry': {
        const copy = { ...structuredClone(entry), id: createEntry().id };
        ui.open.add(copy.id);
        ui.save();
        focusLater(`[data-id="${copy.id}"] [data-entry-field="title"]`);
        store.update((cv) => {
          const entries = findSection(cv, section.id).entries;
          entries.splice(entries.findIndex((e) => e.id === entry.id) + 1, 0, copy);
        }, { structural: true });
        break;
      }

      case 'delete-entry':
        focusLater(`[data-id="${section.id}"] [data-action="add-entry"]`);
        store.update((cv) => {
          const s = findSection(cv, section.id);
          s.entries = s.entries.filter((e) => e.id !== entry.id);
        }, { structural: true });
        break;

      case 'add-bullet':
        focusLater(bulletSelector(entry, entry.bullets.length));
        updateEntry(section, entry, (e) => { e.bullets.push(''); }, { structural: true });
        break;

      case 'delete-bullet': {
        const index = Number(button.dataset.index);
        focusLater(entry.bullets.length > 1
          ? bulletSelector(entry, Math.max(0, index - 1))
          : `[data-id="${entry.id}"] [data-action="add-bullet"]`, 'end');
        updateEntry(section, entry, (e) => { e.bullets.splice(index, 1); }, { structural: true });
        break;
      }

      case 'use-calendar': {
        const key = button.dataset.field;
        focusLater(`[data-id="${entry.id}"] [data-entry-field="${key}"]`);
        updateEntry(section, entry, (e) => { e[key] = ''; }, { structural: true });
        break;
      }

      case 'toggle-hidden':
        focusLater(`[data-id="${section.id}"] [data-action="toggle-hidden"]`);
        store.update((cv) => { const s = findSection(cv, section.id); s.hidden = !s.hidden; }, { structural: true });
        break;

      case 'delete-section':
        if (!confirm(`Delete the “${section.title || 'Untitled'}” section and all its entries?\n\nYou can undo this with Ctrl+Z.`)) return;
        store.update((cv) => { cv.sections = cv.sections.filter((s) => s.id !== section.id); }, { structural: true });
        break;

      case 'add-section': {
        const preset = SECTION_PRESETS[Number(button.dataset.preset)];
        const fresh = createSection({ ...preset });
        if (fresh.kind === 'entries') {
          const first = createEntry();
          fresh.entries.push(first);
          ui.open.add(first.id);
        }
        ui.open.add(fresh.id);
        ui.save();
        focusLater(`[data-id="${fresh.id}"] .card-title-input`);
        store.update((cv) => cv.sections.push(fresh), { structural: true });
        break;
      }
      default:
    }
  });

  enableSorting(root, scroller, (kind, list, ids, movedId) => {
    store.update((cv) => {
      if (kind === 'section') {
        focusLater(`[data-id="${movedId}"] [data-drag]`);
        cv.sections = ids.map((id) => cv.sections.find((s) => s.id === id));
      } else if (kind === 'entry') {
        focusLater(`[data-id="${movedId}"] [data-drag]`);
        const s = findSection(cv, list.dataset.sectionId);
        s.entries = ids.map((id) => s.entries.find((e) => e.id === id));
      } else if (kind === 'bullet') {
        const sectionId = list.closest('[data-sortable="section"]').dataset.id;
        const entryId = list.closest('[data-sortable="entry"]').dataset.id;
        const e = findSection(cv, sectionId).entries.find((x) => x.id === entryId);
        const order = ids.map((id) => Number(id.slice(1)));
        e.bullets = order.map((i) => e.bullets[i]);
        focusLater(`[data-id="${entryId}"] [data-sortable="bullet"][data-id="b${order.indexOf(Number(movedId.slice(1)))}"] [data-drag]`);
      }
    }, { structural: true });
  });

  /** Call after each re-render. */
  return function afterRender() {
    if (!pending) return;
    const { selector, caret } = pending;
    pending = null;
    const el = root.querySelector(selector);
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (caret !== undefined && typeof el.setSelectionRange === 'function' && el.type !== 'month') {
      const position = caret === 'end' ? el.value.length : caret;
      el.setSelectionRange(position, position);
    }
  };
}

const findSection = (cv, id) => cv.sections.find((s) => s.id === id);

function toggleCard(root, ui, id) {
  const body = root.querySelector(`#body-${CSS.escape(id)}`);
  if (body) setCardOpen(root, ui, id, body.hidden);
}

function setCardOpen(root, ui, id, open) {
  const body = root.querySelector(`#body-${CSS.escape(id)}`);
  if (!body || body.hidden !== open) return;
  body.hidden = !open;
  if (open) {
    ui.open.add(id);
    body.querySelectorAll('textarea').forEach(autosize);
  } else {
    ui.open.delete(id);
  }
  ui.save();
  root.querySelectorAll(`[data-action="toggle"][data-target="${CSS.escape(id)}"]`).forEach((btn) => {
    btn.setAttribute('aria-expanded', String(open));
    if (btn.classList.contains('toggle-btn')) {
      btn.setAttribute('aria-label', btn.getAttribute('aria-label').replace(/^(Expand|Collapse)/, open ? 'Collapse' : 'Expand'));
    }
  });
}

/**
 * Opens the cards that hold a field, scrolls to it, focuses it and briefly
 * highlights it. `target` is a preview data-goto value (see preview.js);
 * for a bullet it ends with the bullet's index.
 */
export function revealField(root, ui, target) {
  const [kind, ...raw] = target.split(':');
  const parts = raw.map((p) => CSS.escape(p)); // ids come from user data
  let cards = [];
  let selector = null;

  if (kind === 'personal') {
    cards = ['personal'];
    selector = `[data-personal="${parts[0]}"]`;
  } else if (kind === 'section') {
    const [sectionId, fieldName] = parts;
    cards = fieldName === 'content' ? [raw[0]] : [];
    selector = fieldName === 'content'
      ? `[data-id="${sectionId}"] [data-section-field="content"]`
      : `[data-id="${sectionId}"] .card-title-input`;
  } else if (kind === 'entry') {
    const [, entryId, fieldName, index] = parts;
    cards = [raw[0], raw[1]];
    selector = fieldName === 'bullets'
      ? `[data-id="${entryId}"] [data-bullet="${index}"]`
      : `[data-id="${entryId}"] [data-entry-field="${fieldName}"]`;
  }

  cards.forEach((id) => setCardOpen(root, ui, id, true));
  const el = selector && root.querySelector(selector);
  if (!el) return;

  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  if (el.tagName === 'TEXTAREA') el.select();

  const highlight = el.closest('.bullet-item') ?? el.closest('.field') ?? el;
  highlight.classList.remove('is-flash');
  void highlight.offsetWidth; // restart the animation if it is already running
  highlight.classList.add('is-flash');
  highlight.addEventListener('animationend', () => highlight.classList.remove('is-flash'), { once: true });
}

/** Keeps screen-reader labels on per-item buttons in step with a renamed title. */
function updateHandleLabels(itemEl, name, noun) {
  const scope = noun === 'section' ? itemEl.querySelector('.card-head') : itemEl.querySelector('.entry-head');
  scope.querySelectorAll('[aria-label]').forEach((el) => {
    const label = el.getAttribute('aria-label');
    const verb = label.match(/^(Reorder|Hide|Show|Delete|Duplicate|Expand|Collapse)/)?.[0];
    if (verb && !['Expand', 'Collapse'].includes(verb)) {
      el.setAttribute('aria-label', `${verb} ${noun === 'section' ? 'section ' : ''}${name}`);
    } else if (verb) {
      el.setAttribute('aria-label', `${verb} ${name}`);
    }
  });
}
