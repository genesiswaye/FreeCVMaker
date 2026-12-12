/** The style toolbar above the preview (layout, font, size, spacing, margins, accent). */
import { LAYOUTS, SUBTITLE_STYLES, STYLE_LIMITS, ACCENT_SWATCHES } from './model.js';
import { FONTS } from './fonts.js';
import { escapeHtml as esc } from './utils.js';

const FORMATTERS = {
  lineHeight: (v) => Number(v).toFixed(2),
  margin: (v) => `${v} mm`,
};

export function initStyleControls(bar, store) {
  bar.querySelector('[data-style="layout"]').innerHTML = LAYOUTS
    .map((l) => `<option value="${l.id}">${esc(l.label)}</option>`).join('');
  bar.querySelector('[data-style="subtitleStyle"]').innerHTML = SUBTITLE_STYLES
    .map((s) => `<option value="${s.id}">${esc(s.label)}</option>`).join('');
  bar.querySelector('[data-style="font"]').innerHTML = Object.keys(FONTS)
    .map((name) => `<option value="${esc(name)}" style="font-family:'${esc(name)}'">${esc(name)}</option>`).join('');

  const swatches = bar.querySelector('#swatches');
  swatches.insertAdjacentHTML('afterbegin', ACCENT_SWATCHES.map((c) => `
    <button type="button" class="swatch" data-accent="${c}" style="--swatch:${c}" aria-label="Accent colour ${c}"></button>`).join(''));

  const setStyle = (key, value) =>
    store.update((cv) => { cv.style[key] = value; }, { mergeKey: `style.${key}` });

  bar.addEventListener('input', (event) => {
    const key = event.target.dataset.style;
    if (!key) return;
    let value = event.target.value;
    if (key in STYLE_LIMITS) {
      value = Number(value);
      const { min, max } = STYLE_LIMITS[key];
      // Ignore out-of-range values mid-typing (e.g. "1" on the way to "12").
      if (!Number.isFinite(value) || value < min || value > max) return;
    }
    setStyle(key, value);
  });

  swatches.addEventListener('click', (event) => {
    const swatch = event.target.closest('[data-accent]');
    if (swatch) setStyle('accent', swatch.dataset.accent);
  });

  /** Reflects the current style in the controls (after load, undo, import…). */
  return function sync(style) {
    bar.querySelectorAll('[data-style]').forEach((input) => {
      const value = String(style[input.dataset.style]);
      if (input.value !== value && document.activeElement !== input) input.value = value;
    });
    bar.querySelectorAll('[data-output]').forEach((out) => {
      const key = out.dataset.output;
      out.textContent = (FORMATTERS[key] ?? String)(style[key]);
    });
    bar.querySelectorAll('[data-accent]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.accent.toLowerCase() === style.accent.toLowerCase()));
    });
  };
}
