/**
 * Installing the planner as an app (v0.58). Chrome, Edge and Android fire `beforeinstallprompt`
 * once, early, so it is caught here when the app loads and kept for the Install button.
 * iPhone and iPad Safari have no such prompt: there the button shows Add to Home Screen steps.
 */
type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: Prompt | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as Prompt; emit(); });
  window.addEventListener('appinstalled', () => { deferred = null; emit(); });
}

export const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const canPrompt = () => !!deferred;
export const subscribeInstall = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export async function promptInstall() {
  if (!deferred) return false;
  const d = deferred;
  await d.prompt();
  const { outcome } = await d.userChoice;
  deferred = null;
  emit();
  return outcome === 'accepted';
}
