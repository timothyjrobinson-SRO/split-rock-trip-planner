import { getStore } from './store';

/** The address of one discussion, for sharing anywhere (v0.204.6). */
export const discussionLink = (tripId: string, topicId: string) => `${location.origin}${location.pathname}#/trip/${encodeURIComponent(tripId)}/discussions?t=${encodeURIComponent(topicId)}`;

/** The part after "#" when a web address points into this app, or '' when it goes somewhere else. */
export function appPath(href: string): string {
  try {
    const u = new URL(href);
    return u.origin === location.origin && u.pathname === location.pathname && /^#\/./.test(u.hash) ? u.hash : '';
  } catch { return ''; }
}

/** What to call a link to a discussion: its title, when it's on the trip that's open. '' for any other link. */
export function appLinkLabel(href: string): string {
  const m = /^#\/trip\/([^/?]+)\/discussions\?(.*)$/.exec(appPath(href));
  const topic = m && new URLSearchParams(m[2]).get('t');
  if (!m || !topic || topic === 'cards' || topic === 'announcements') return '';
  const here = /^#\/trip\/([^/?]+)/.exec(location.hash)?.[1];
  const title = here === m[1] ? getStore(decodeURIComponent(m[1])).get<{ title?: string }>('topic', topic)?.title : '';
  return title ? `Discussion: ${title}` : 'Discussion in the trip planner';
}

/** Links into the app open right here, not in a new tab. Ctrl, Cmd, Shift and middle clicks still open a tab. */
export function openAppLinksHere() {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.('a[target="_blank"]') as HTMLAnchorElement | null;
    // Only links people wrote in announcements, comments and discussions.
    if (!a || a.isContentEditable || !a.closest('.richtext, .cm-text, .disc-text')) return;
    const path = appPath(a.href);
    if (!path) return;
    e.preventDefault();
    location.hash = path;
    window.scrollTo(0, 0);
  });
}

/** Copies text, with an older method for browsers that block the newer one. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* try the older way */ }
  const t = document.createElement('textarea');
  t.value = text; t.readOnly = true; t.style.cssText = 'position:fixed;top:0;opacity:0';
  document.body.append(t); t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* not allowed */ }
  t.remove();
  return ok;
}
