/**
 * Font catalogue: font name → fallback stack.
 * Web fonts are loaded from Google Fonts only when selected; system fonts
 * (installed on Windows and macOS) need no download.
 */

const GF_AXES = 'ital,wght@0,400;0,700;1,400;1,700';

/** Installed with the OS. On Linux, Times New Roman falls back to its metric twin, Liberation Serif. */
const SYSTEM_FONTS = new Set(['Times New Roman']);

export const FONTS = {
  'Lato': 'sans-serif',
  'Source Sans 3': 'sans-serif',
  'Open Sans': 'sans-serif',
  'Roboto': 'sans-serif',
  'Inter': 'sans-serif',
  'Noto Sans': 'sans-serif',
  'Carlito': 'sans-serif',
  'Times New Roman': '"Liberation Serif", Times, serif',
  'Tinos': 'serif',
  'Source Serif 4': 'serif',
  'Merriweather': 'serif',
  'EB Garamond': 'serif',
  'Libre Baskerville': 'serif',
};

export const DEFAULT_FONT = 'Lato';

export const fontStack = (name) => `"${name}", ${FONTS[name] ?? 'sans-serif'}`;

const requested = new Map();

/** Injects the stylesheet for a font (once) and resolves when its faces are ready. */
export function loadFont(name) {
  if (!(name in FONTS) || SYSTEM_FONTS.has(name)) return Promise.resolve();
  if (!requested.has(name)) {
    const family = `${name.replace(/ /g, '+')}:${name === 'Libre Baskerville' ? 'ital,wght@0,400;0,700;1,400' : GF_AXES}`;
    const link = Object.assign(document.createElement('link'), {
      rel: 'stylesheet',
      href: `https://fonts.googleapis.com/css2?family=${family}&display=swap`,
    });
    const ready = new Promise((resolve) => {
      link.onload = () => Promise.all([
        document.fonts.load(`400 12px "${name}"`),
        document.fonts.load(`700 12px "${name}"`),
        document.fonts.load(`italic 400 12px "${name}"`),
      ]).catch(() => {}).then(resolve);
      link.onerror = resolve; // offline: fall back to the generic family
    });
    document.head.append(link);
    requested.set(name, ready);
  }
  return requested.get(name);
}
