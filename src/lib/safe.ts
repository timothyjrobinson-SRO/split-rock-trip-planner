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
