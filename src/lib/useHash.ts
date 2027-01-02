import { useEffect, useState } from 'react';

export function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean);
}

export const go = (path: string) => {
  window.location.hash = '/' + path;
};

/**
 * Opens a page and scrolls to one place on it (v0.81.1): the element with id `anchor`, once it has
 * drawn. Used by the trip home widgets' Details links, so you land on the matching card.
 */
export const goTo = (path: string, anchor: string) => {
  try { sessionStorage.setItem('srtp:scrollTo', anchor); } catch { /* storage off */ }
  if (window.location.hash === '#/' + path) scrollToPending();
  else go(path);
};

/** Scrolls to the place goTo asked for, waiting up to 3 s for it to appear, then flashes it. */
export function scrollToPending() {
  let id = '';
  try { id = sessionStorage.getItem('srtp:scrollTo') || ''; } catch { return; }
  if (!id) return;
  const t0 = Date.now();
  const tick = () => {
    const el = document.getElementById(id);
    if (el) {
      try { sessionStorage.removeItem('srtp:scrollTo'); } catch { /* ignore */ }
      // A folded card (a <details>) opens when a link jumps to it.
      if (el instanceof HTMLDetailsElement) el.open = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.classList.add('scroll-flash');
      window.setTimeout(() => el.classList.remove('scroll-flash'), 1800);
    } else if (Date.now() - t0 < 3000) window.setTimeout(tick, 100);
    else try { sessionStorage.removeItem('srtp:scrollTo'); } catch { /* ignore */ }
  };
  // After the page's own "start at the top" has run.
  window.setTimeout(tick, 60);
}
