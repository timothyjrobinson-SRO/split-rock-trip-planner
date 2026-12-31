/**
 * Trip themes (v0.201). A trip's leaders can pick its two colours from a short list, and the whole
 * planner repaints: everywhere the SRO pink was becomes the first colour, and the SRO navy and blue
 * become the second.
 *
 * The list is short on purpose. Each first colour is about as bright and as strong as the SRO pink,
 * and each comes with a partner built the way SRO's own pair is: a deep, dark, cooler colour (for the
 * top bar, headings and solid buttons) plus a lighter shade of it (for small labels and links).
 * Leaders can mix any first colour with any partner, but nothing outside the list.
 *
 * Readable text is worked out here, not left to chance:
 *  - Text in the first colour on a white card is darkened until it reaches 4.5:1 (the WCAG level for
 *    normal text). Big numbers only need 3:1 (the level for large text), so they keep more colour.
 *  - Text on a filled button uses white or near-black, whichever stands out more ("reverse" text on
 *    light colours such as orange and green), and the button's fill is deepened just enough for 4.5:1.
 *  - The second colour is always dark, so white text on it and its text on white both pass easily.
 * Every value the CSS uses is a variable (--t1…, --t2…), set on the page by applyTheme().
 */

export type ThemeChoice = { primary?: string; secondary?: string; font?: string };

/** Heading fonts (v0.202): three free Google Fonts. Body text stays Open Sans. */
export const FONTS = [
  { id: 'lexend', name: 'Lexend', note: 'SRO\'s clean, modern look', family: 'Lexend', css: '' },
  { id: 'serif', name: 'Fraunces', note: 'A friendly serif, like a guidebook', family: 'Fraunces', css: 'Fraunces:wght@500;600;700' },
  { id: 'rounded', name: 'Nunito', note: 'Soft and rounded', family: 'Nunito', css: 'Nunito:wght@600;700;800' },
] as const;

export const PRIMARIES = [
  { id: 'pink', name: 'SRO pink', hex: '#EA2088', partner: 'navy' },
  { id: 'orange', name: 'Orange', hex: '#E8641E', partner: 'midnight' },
  { id: 'blue', name: 'Blue', hex: '#1E6FDC', partner: 'forest' },
  { id: 'green', name: 'Green', hex: '#1F9A58', partner: 'indigo' },
  { id: 'red', name: 'Red', hex: '#D92D3A', partner: 'slate' },
  { id: 'purple', name: 'Purple', hex: '#8B3CD6', partner: 'teal' },
] as const;

/** The partners: [dark, lighter shade]. */
export const SECONDARIES = [
  { id: 'navy', name: 'Navy', dark: '#0F1253', mid: '#2F4AB8' },
  { id: 'midnight', name: 'Midnight blue', dark: '#0E2A4F', mid: '#2B63A8' },
  { id: 'forest', name: 'Forest', dark: '#0F3B2B', mid: '#2A7A57' },
  { id: 'indigo', name: 'Indigo', dark: '#1E1452', mid: '#5A3DBF' },
  { id: 'slate', name: 'Slate', dark: '#1D2433', mid: '#4A5A78' },
  { id: 'teal', name: 'Deep teal', dark: '#0B3B45', mid: '#18798A' },
] as const;

// ---------- colour maths ----------

type RGB = [number, number, number];
const rgb = (hex: string): RGB => { const h = hex.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB; };
const hex = (c: RGB) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
/** Relative luminance (WCAG). */
export function lum(h: string) {
  const [r, g, b] = rgb(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Contrast ratio between two colours, 1 to 21. */
export function contrast(a: string, b: string) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
/** Blend a toward b by t (0 = a, 1 = b). */
export function mix(a: string, b: string, t: number) { const p = rgb(a), q = rgb(b); return hex([0, 1, 2].map((i) => p[i] + (q[i] - p[i]) * t) as RGB); }
/** Darken (toward a deep shade of the same hue) until it reaches the contrast asked for against bg. */
function deepen(c: string, bg: string, target: number) {
  for (let t = 0; t <= 1; t += 0.02) { const d = mix(c, '#000000', t); if (contrast(d, bg) >= target) return d; }
  return '#000000';
}

const WHITE = '#FFFFFF', INK = '#1C1B1F';

/** Every CSS variable for one theme. */
export function themeVars(choice?: ThemeChoice | null, dark = isDark()): Record<string, string> {
  const p = PRIMARIES.find((x) => x.id === choice?.primary) || PRIMARIES[0];
  const s = SECONDARIES.find((x) => x.id === (choice?.secondary || p.partner)) || SECONDARIES[0];
  const t1: string = p.hex;
  // Text on a filled button: white or near-black, whichever stands out more.
  const onT1 = contrast(WHITE, t1) >= contrast(INK, t1) ? WHITE : INK;
  // The fill behind that text, deepened (or, for dark text, lightened) just enough for 4.5:1.
  let btn = t1;
  for (let t = 0; t <= 1 && contrast(onT1, btn) < 4.5; t += 0.02) btn = mix(t1, onT1 === WHITE ? '#000000' : '#FFFFFF', t);
  const onT2 = contrast(WHITE, s.dark) >= contrast(INK, s.dark) ? WHITE : INK;
  const onT2m = contrast(WHITE, s.mid) >= contrast(INK, s.mid) ? WHITE : INK;
  const r = (h: string) => rgb(h).join(', ');
  if (dark) {
    // Dark mode: text in the theme colours is lifted (toward white) until it reads on the dark cards.
    const card = DARK_CARD;
    const lift = (c: string, target: number) => { for (let t = 0; t <= 1; t += 0.02) { const d = mix(c, WHITE, t); if (contrast(d, card) >= target) return d; } return WHITE; };
    return {
      '--t1': t1, '--t1-rgb': r(t1),
      '--t1-ink': lift(t1, 4.5), '--t1-display': lift(t1, 3), '--t1-hover': lift(t1, 5.5),
      '--t1-btn': btn, '--t1-btn-hover': mix(btn, onT1 === WHITE ? '#000000' : '#FFFFFF', 0.1), '--on-t1': onT1,
      '--t1-soft': mix(t1, card, 0.82), '--t1-line': mix(t1, card, 0.55), '--t1-bright': lift(t1, 6), '--t1-deep': lift(t1, 7),
      '--t2': s.dark, '--t2-rgb': r(s.dark), '--t2-hover': mix(s.dark, WHITE, 0.12), '--on-t2': onT2,
      '--t2-text': lift(s.mid, 9), '--t2-mid': s.mid, '--t2m-rgb': r(s.mid), '--t2-ink': lift(s.mid, 4.5), '--on-t2m': onT2m,
      '--t2-soft': mix(s.mid, card, 0.8),
      '--topo-tint': p.id === 'pink' && s.id === 'navy' ? '#7b6fe0' : mix(s.mid, t1, 0.25),
    };
  }
  return {
    '--t1': t1,
    '--t1-rgb': r(t1),
    '--t1-ink': deepen(t1, WHITE, 4.5),
    '--t1-display': deepen(t1, WHITE, 3),
    '--t1-hover': deepen(mix(t1, '#000000', 0.12), WHITE, 4.5),
    '--t1-btn': btn,
    '--t1-btn-hover': mix(btn, onT1 === WHITE ? '#000000' : '#FFFFFF', 0.1),
    '--on-t1': onT1,
    '--t1-soft': mix(t1, WHITE, 0.93),
    '--t1-line': mix(t1, WHITE, 0.72),
    '--t1-bright': mix(t1, WHITE, 0.45),
    '--t1-deep': mix(t1, '#000000', 0.5),
    '--t2': s.dark,
    '--t2-rgb': r(s.dark),
    '--t2-text': s.dark,
    '--t2-hover': mix(s.dark, WHITE, 0.12),
    '--on-t2': onT2,
    '--t2-mid': s.mid,
    '--t2m-rgb': r(s.mid),
    '--t2-ink': deepen(s.mid, WHITE, 4.5),
    '--on-t2m': onT2m,
    '--t2-soft': mix(s.mid, WHITE, 0.9),
    // The tint washed over the river map behind the header.
    '--topo-tint': p.id === 'pink' && s.id === 'navy' ? '#7b6fe0' : mix(s.mid, t1, 0.25),
  };
}

const DARK_CARD = '#1B1D27';

// ---------- light or dark (v0.202): each person's own choice, on this device and in their profile ----------

export type Appearance = 'auto' | 'light' | 'dark';
const MODE_KEY = 'srtp:appearance';
export function getAppearance(): Appearance {
  try { const v = localStorage.getItem(MODE_KEY); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return 'auto'; }
}
const mq = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null);
export function isDark() {
  if (typeof document === 'undefined') return false;
  const a = getAppearance();
  return a === 'dark' || (a === 'auto' && !!mq()?.matches);
}
export function setAppearance(a: Appearance) {
  try { if (a === 'auto') localStorage.removeItem(MODE_KEY); else localStorage.setItem(MODE_KEY, a); } catch { /* private mode */ }
  applyTheme(current);
}
let current: ThemeChoice | null | undefined = null;
let watching = false;

/** Load a heading font from Google Fonts the first time it's needed. */
export function loadFont(id: string) {
  const f = FONTS.find((x) => x.id === id);
  if (!f?.css || document.getElementById('font-' + f.id)) return;
  const l = document.createElement('link');
  l.id = 'font-' + f.id; l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?family=${f.css}&display=swap`;
  document.head.appendChild(l);
}

/** Put a theme on the page (the trip's, or SRO's when there's none), in light or dark. */
export function applyTheme(choice?: ThemeChoice | null) {
  current = choice;
  const root = document.documentElement;
  const dark = isDark();
  root.dataset.mode = dark ? 'dark' : 'light';
  for (const [k, v] of Object.entries(themeVars(choice, dark))) root.style.setProperty(k, v);
  const f = FONTS.find((x) => x.id === choice?.font) || FONTS[0];
  loadFont(f.id);
  root.style.setProperty('--head-face', `'${f.family}'`);
  if (!watching) { watching = true; mq()?.addEventListener?.('change', () => applyTheme(current)); }
}

/** One colour from the page's current theme, for maps and drawings that can't read CSS. */
export function themeColor(name: string, fallback: string) {
  try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch { return fallback; }
}

/**
 * How much white to wash over a banner picture so the header text stays readable, like Google Sites'
 * readability setting. Looks at the darkest tenth of the picture (shrunk to 64 px wide) and finds the
 * wash that lifts it enough for the header's grey text (#5f5f6e) to reach 4.5:1. Between 0.3 and 0.88.
 */
export async function autoWash(url: string): Promise<number> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  await img.decode();
  const w = 64, h = Math.max(1, Math.round((64 * img.naturalHeight) / img.naturalWidth));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const ls: number[] = [];
  for (let i = 0; i < d.length; i += 4) ls.push(lum(hex([d[i], d[i + 1], d[i + 2]])));
  ls.sort((a, b) => a - b);
  const dark = ls[Math.floor(ls.length * 0.1)] ?? 0;
  // Grey text needs the background at luminance ≥ 4.5 × (L(text) + 0.05) − 0.05.
  const need = 4.5 * (lum('#5F5F6E') + 0.05) - 0.05;
  // Washing with white at strength a: each channel moves a of the way to white. Search for a.
  const gray = (L: number) => { const s = L <= 0.0031308 ? L * 12.92 : 1.055 * L ** (1 / 2.4) - 0.055; return hex([s * 255, s * 255, s * 255]); };
  for (let a = 0.3; a <= 0.88; a += 0.02) if (lum(mix(gray(dark), WHITE, a)) >= need) return Math.round(a * 100) / 100;
  return 0.88;
}
