import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { myProfileId, profileStore, type Profile } from '../lib/profile';

/**
 * First-time tour (v0.128). Six short tips that point at the main parts of a trip the first time
 * someone opens a trip's home page on this device. Next and Back step through; Skip, Escape or the
 * last step's Done end it, and it doesn't come back unless asked for (⋮ › Show the tour again).
 */

const KEY = 'srtp:tour:trip:v1';
export const TOUR_EVENT = 'srtp:tour';
// v0.132: seen is kept on the person's profile (their account), so it shows once, not once per
// device. This device's note is kept too, for people without a profile yet.
const myProf = () => { const id = myProfileId(); return id ? profileStore().get<Profile>('profile', id) : undefined; };
export const tourSeen = () => {
  try { if (localStorage.getItem(KEY) === 'done') return true; } catch { return true; }
  if (myProf()?.tourSeen) { try { localStorage.setItem(KEY, 'done'); } catch { /* */ } return true; }
  return false;
};
const markSeen = () => {
  try { localStorage.setItem(KEY, 'done'); } catch { /* private mode */ }
  const id = myProfileId(); const p = myProf();
  if (id && p && !p.tourSeen) profileStore().put('profile', id, { ...p, tourSeen: new Date().toISOString() });
};
/** Starts the tour again from the ⋮ menu. */
export const replayTour = () => window.dispatchEvent(new Event(TOUR_EVENT));

type Step = { targets: string[]; title: string; body: string };

const STEPS: Step[] = [
  {
    targets: ['.dash.home2'],
    title: 'Your trip at a glance',
    body: 'This home page sums up the trip: discussions, who\'s coming, your tasks, the weather, water levels and more. Tap any tile to open the full page behind it.',
  },
  {
    targets: ['[data-tour="tab-details"]'],
    title: 'Trip details',
    body: 'The facts of the trip: the crew, the route and conditions, reservations, tents, the map and shared costs.',
  },
  {
    targets: ['[data-tour="tab-itinerary"]'],
    title: 'Trip plan',
    body: 'How the trip comes together: group decisions, the to-do lists before and after the trip, the day-by-day itinerary and discussions.',
  },
  {
    targets: ['[data-tour="tab-deckplate"]'],
    title: 'My details',
    body: 'Your own page for this trip: your to-do list, your roles, and what the group still needs from you.',
  },
  {
    targets: ['[data-tour="tab-menu"]', '[data-tour="tab-gear"]'],
    title: 'Food and gear',
    body: 'Plan the menu, recipes and shopping list in Food. Sort out boats, group gear and what you\'re bringing in Gear.',
  },
  {
    targets: ['.topbar .me-btn'],
    title: 'Your profile and settings',
    body: 'Tap your picture for your paddler profile: contact and emergency details, health and diet, experience and boats. It follows you to every trip. The ⋮ menu beside it has more, like getting ready for offline.',
  },
];

type Box = { top: number; left: number; width: number; height: number };
const PAD = 6;

function measure(sel: string[]): Box | null {
  const rects = sel.map((s) => document.querySelector(s)?.getBoundingClientRect()).filter((r): r is DOMRect => !!r && r.width > 0);
  if (!rects.length) return null;
  const top = Math.min(...rects.map((r) => r.top)), left = Math.min(...rects.map((r) => r.left));
  const bottom = Math.max(...rects.map((r) => r.bottom)), right = Math.max(...rects.map((r) => r.right));
  // Keep the spotlight on screen (the home page is taller than the window).
  const vt = Math.max(top, 4), vb = Math.min(bottom, window.innerHeight - 4);
  return { top: vt - PAD, left: left - PAD, width: right - left + PAD * 2, height: Math.max(0, vb - vt) + PAD * 2 };
}

export function TripTour({ ready }: { ready: boolean }) {
  const [i, setI] = useState<number | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [card, setCard] = useState<{ top: number; left: number; arrow: 'up' | 'down' | 'none'; ax: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  // Start once, the first time a trip's home page is ready and nothing else (a dialog) is open.
  useEffect(() => {
    if (!ready || tourSeen()) return;
    let waited = 0;
    const t = setInterval(() => {
      // Give this device a few seconds to load the profile, which may say the tour was seen elsewhere.
      if (tourSeen()) { clearInterval(t); return; }
      if ((waited += 800) < 2400 && myProfileId() && !myProf()) return;
      if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return;
      if (!document.querySelector('.dash.home2')) return;
      clearInterval(t);
      window.scrollTo(0, 0);
      setI(0);
    }, 800);
    return () => clearInterval(t);
  }, [ready]);
  useEffect(() => {
    const go = () => { window.scrollTo(0, 0); setI(0); };
    window.addEventListener(TOUR_EVENT, go);
    return () => window.removeEventListener(TOUR_EVENT, go);
  }, []);

  const place = useCallback(() => {
    if (i === null) return;
    const b = measure(STEPS[i].targets);
    setBox(b);
    const el = cardRef.current;
    if (!el) return;
    const cw = el.offsetWidth, ch = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, gap = 14;
    if (!b) { setCard({ top: Math.max(16, (vh - ch) / 2), left: Math.max(12, (vw - cw) / 2), arrow: 'none', ax: 0 }); return; }
    const cx = b.left + b.width / 2;
    const left = Math.min(Math.max(12, cx - cw / 2), vw - cw - 12);
    const ax = Math.min(Math.max(20, cx - left), cw - 20);
    if (b.top + b.height + gap + ch <= vh - 8) setCard({ top: b.top + b.height + gap, left, arrow: 'up', ax });
    else if (b.top - gap - ch >= 8) setCard({ top: b.top - gap - ch, left, arrow: 'down', ax });
    // A big target (the home page): the tip sits inside it, near the top.
    else setCard({ top: Math.min(Math.max(b.top + 24, 80), vh - ch - 12), left: Math.max(12, (vw - cw) / 2), arrow: 'none', ax: 0 });
  }, [i]);

  useLayoutEffect(() => {
    if (i === null) return;
    // Tabs can be scrolled sideways on a phone: bring this step's tab into view first.
    const first = document.querySelector(STEPS[i].targets[0]);
    if (first && STEPS[i].targets[0].startsWith('[data-tour')) first.scrollIntoView({ block: 'nearest', inline: 'center' });
    place();
    const t = setTimeout(place, 320);
    nextRef.current?.focus({ preventScroll: true });
    return () => clearTimeout(t);
  }, [i, place]);
  useEffect(() => {
    if (i === null) return;
    const on = () => place();
    window.addEventListener('resize', on);
    window.addEventListener('scroll', on, true);
    return () => { window.removeEventListener('resize', on); window.removeEventListener('scroll', on, true); };
  }, [i, place]);

  const end = () => { markSeen(); setI(null); setBox(null); setCard(null); };
  useEffect(() => {
    if (i === null) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') end();
      else if (e.key === 'ArrowRight') setI((n) => (n === null ? n : Math.min(STEPS.length - 1, n + 1)));
      else if (e.key === 'ArrowLeft') setI((n) => (n === null ? n : Math.max(0, n - 1)));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [i]);

  if (i === null) return null;
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <div className="tour" aria-live="polite">
      {/* Clicks outside the tip do nothing while the tour is open. */}
      <div className="tour-block" onClick={(e) => e.stopPropagation()} />
      {box ? <div className="tour-spot" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} /> : <div className="tour-dim" />}
      <div ref={cardRef} className={'tour-card' + (card ? '' : ' measuring') + (card?.arrow && card.arrow !== 'none' ? ' arrow-' + card.arrow : '')}
        style={card ? { top: card.top, left: card.left, ['--ax' as string]: card.ax + 'px' } : undefined}
        role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body">
        <p className="tour-count">{i + 1} of {STEPS.length}</p>
        <h2 id="tour-title">{s.title}</h2>
        <p id="tour-body">{s.body}</p>
        <div className="tour-actions">
          {!last && <button type="button" className="text-btn small tour-skip" onClick={end}>Skip tour</button>}
          <span className="tour-dots" aria-hidden="true">{STEPS.map((_, n) => <span key={n} className={n === i ? 'on' : ''} />)}</span>
          {i > 0 && <button type="button" className="outlined small" onClick={() => setI(i - 1)}>Back</button>}
          <button ref={nextRef} type="button" className="filled small" onClick={() => (last ? end() : setI(i + 1))}>{last ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}
