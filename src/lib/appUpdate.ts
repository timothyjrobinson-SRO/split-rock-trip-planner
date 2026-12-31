/**
 * Getting new versions quickly (v0.200).
 *
 * The app is saved on each device (a service worker) so it opens offline. Before, a new version was
 * only picked up when the app was opened again, and then shown on the next refresh, so it often took
 * several refreshes. Now the app looks for a new version every minute while it's open (and whenever
 * it comes back to the front). When one has downloaded:
 *   - if the app is in the background, it switches to it straight away;
 *   - otherwise a small bar says a new version is ready, with a Reload button, so nothing you are
 *     typing is lost by a reload you didn't ask for.
 * GitHub itself still takes a minute or two to publish a change after it's pushed.
 */
import { useSyncExternalStore } from 'react';

let waiting: ServiceWorker | null = null;
let applying = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function applyUpdate() {
  if (!waiting || typeof waiting.postMessage !== 'function') { location.reload(); return; }
  applying = true;
  waiting.postMessage({ type: 'SKIP_WAITING' });
  // If the new version takes control, the page reloads (below); if it somehow doesn't, reload anyway.
  setTimeout(() => location.reload(), 3000);
}

export function useUpdateReady() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => !!waiting, () => false);
}

export function startUpdates() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD || import.meta.env.MODE === 'single') return;
  // v0.202.1: the new version now takes over on its own. When it does, reload straight away if nobody is
  // looking; otherwise show the bar so a reload never interrupts typing.
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (applying || document.visibilityState === 'hidden') { location.reload(); return; }
    if (!hadController) return; // the very first install on this device: this page is already current
    if (!waiting) { waiting = {} as ServiceWorker; emit(); }
  });
  // A page left open from an older version can ask for a part of the app that the new version replaced:
  // reload to the new version instead of showing a broken page.
  window.addEventListener('vite:preloadError', () => location.reload());
  navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js', { scope: import.meta.env.BASE_URL }).then((reg) => {
    const found = (w: ServiceWorker) => {
      waiting = w;
      emit();
      if (document.visibilityState === 'hidden') applyUpdate();
    };
    if (reg.waiting && navigator.serviceWorker.controller) found(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) found(w); });
    });
    const check = () => { if (navigator.onLine) reg.update().catch(() => { /* offline or GitHub busy: next time */ }); };
    setInterval(() => { if (document.visibilityState === 'visible') check(); }, 60_000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
      else if (waiting) applyUpdate(); // switch while nobody is looking
    });
  }).catch(() => { /* no service worker here (private window, old browser): the app still works online */ });
}
