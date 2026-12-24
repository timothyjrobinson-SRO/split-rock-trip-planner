import exampleCover from '../assets/example-cover.jpg';
import { localCopy } from './offlineFiles';
/**
 * Guards for addresses that come from trip data. Anyone with a trip link can edit the trip,
 * so links and images entered by others are only used if they are ordinary web, email,
 * phone or in-app photo addresses.
 */
const OK = /^(https?:|mailto:|tel:|blob:|data:image\/(png|jpe?g|webp|gif);base64,|data:application\/pdf;base64,)/i;

/** The address if it's safe to link to or show, otherwise undefined (React then renders no link). */
export function safeUrl(u?: string | null): string | undefined {
  if (!u) return undefined;
  const t = String(u).trim();
  return OK.test(t) ? t : undefined;
}

/** Escapes text for the few places a library takes HTML strings (map tooltips). */
export function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/**
 * The address to show a picture from. Google Drive links (thumbnail, uc?export=..., /file/d/...)
 * are turned into Google's direct image address, which loads inside other sites; Drive's own
 * links often don't any more.
 */
export function imgUrl(u?: string | null, width = 1600): string | undefined {
  const safe = safeUrl(u);
  if (!safe) return undefined;
  // A copy saved by "Get this trip ready for offline" (v0.83) wins: it works with no signal.
  const saved = localCopy(safe);
  if (saved) return saved;
  const m = safe.match(/^https:\/\/(?:drive|docs)\.google\.com\/(?:thumbnail\?(?:.*&)?id=|uc\?(?:.*&)?id=|open\?id=|file\/d\/)([\w-]{20,})/);
  return m ? `https://lh3.googleusercontent.com/d/${m[1]}=w${width}` : safe;
}

/** Example trips opened before they came with a photo still get one. */
export function coverFor(cover: string | undefined, name: string) {
  if (cover) return cover;
  return /\(example\)\s*$/i.test(name || '') ? new URL(exampleCover, location.href).href : undefined;
}
