/**
 * Moving to planner.splitrockoutdoors.ca (v0.26).
 *
 * A browser keeps saved data per web address, so the old address (github.io) and the new one
 * can't see each other's storage. On the old address the app offers a "Move" button that carries
 * this device's own keys (profile edit keys, which trips you're on, who you are on each trip,
 * changes not yet synced) to the new address inside the link itself. Trip data comes back from
 * the shared Sheet, so it isn't copied.
 */

export const NEW_ORIGIN = 'https://planner.splitrockoutdoors.ca';
export const onOldAddress = () => /\.github\.io$/i.test(location.hostname);

/** Keys worth moving. Trip caches (srtp:trip:) and since-markers are rebuilt from the Sheet. */
const MOVE_RE = /^srtp:(trips|myProfile|pkey:[\w-]+|me:[\w:-]+|outbox:[\w:-]+|seen:[\w:-]+|planDraft|shopSort|welcomeLater|reviewer|linkPerson)$/;

const toB64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export function moveLink(): string {
  const data: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (MOVE_RE.test(k)) data[k] = localStorage.getItem(k) || '';
  }
  // Demo-mode trips live only on this device, so bring their data too while it's small.
  return `${NEW_ORIGIN}/#/move?d=${toB64(JSON.stringify(data))}`;
}

/** On the new address: take in what the old address sent. Returns how many items came across. */
export function importMove(d: string): number {
  let data: Record<string, string>;
  try { data = JSON.parse(fromB64(d)); } catch { return 0; }
  let n = 0;
  for (const [k, v] of Object.entries(data)) {
    if (!MOVE_RE.test(k) || typeof v !== 'string') continue;
    if (k === 'srtp:trips') {
      // Merge trip lists, keeping anything already here.
      try {
        const here: { id: string }[] = JSON.parse(localStorage.getItem(k) || '[]');
        const there: { id: string }[] = JSON.parse(v);
        const ids = new Set(here.map((t) => t.id));
        localStorage.setItem(k, JSON.stringify([...here, ...there.filter((t) => !ids.has(t.id))].slice(0, 30)));
        n++;
      } catch { /* skip a damaged list */ }
      continue;
    }
    // Never replace something already set on this address.
    if (localStorage.getItem(k) == null) { localStorage.setItem(k, v); n++; }
  }
  return n;
}

/** True once the new address is live (checked quietly, at most once a session). */
export async function newAddressLive(): Promise<boolean> {
  try {
    const cached = sessionStorage.getItem('srtp:newLive');
    if (cached) return cached === '1';
    await fetch(`${NEW_ORIGIN}/config.js?probe=${Date.now()}`, { mode: 'no-cors', cache: 'no-store' });
    sessionStorage.setItem('srtp:newLive', '1');
    return true;
  } catch {
    sessionStorage.setItem('srtp:newLive', '0');
    return false;
  }
}
