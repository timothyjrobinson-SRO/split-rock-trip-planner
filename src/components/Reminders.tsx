import { useState } from 'react';
import { myProfileId, profileStore, type Profile } from '../lib/profile';
import { useTrip } from '../lib/store';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { LIB_URL, fmtDay, liveLibLoans } from '../lib/library';

const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** True on each day of the trip (start date through the last day). */
export function tripToday(startDate: string, days: number) {
  if (!startDate) return false;
  const today = localDate();
  const end = new Date(startDate + 'T12:00');
  end.setDate(end.getDate() + Math.max(1, days) - 1);
  return today >= startDate && today <= localDate(end);
}

type MedPerson = { id: string; name: string; medsReminder?: boolean; medsPeer?: boolean };

/**
 * On trip days: "Take your meds yet?" for paddlers who asked for reminders, and a nudge to
 * everyone else to remind the paddlers who asked the crew to help.
 */
export function MedsPrompt() {
  const { store, me, meta, people, nameOf } = useTripCtx();
  if (!tripToday(meta.startDate, meta.days)) return null;
  const today = localDate();
  const taken = (id: string) => !!store.get('medsTaken', `${id}:${today}`);
  const mark = (id: string) => store.put('medsTaken', `${id}:${today}`, { by: me, at: Date.now() });
  const all = people as MedPerson[];
  const mine = all.find((p) => p.id === me && p.medsReminder && !taken(p.id));
  const others = all.filter((p) => p.id !== me && p.medsPeer && !taken(p.id));
  if (!mine && !others.length) return null;
  return (
    <div className="banner meds">
      {mine && (
        <div className="row wrap">
          <span>💊 <strong>Take your meds yet?</strong></span>
          <button className="small primary" onClick={() => mark(mine.id)}>Yes, taken</button>
        </div>
      )}
      {others.map((p) => (
        <div key={p.id} className="row wrap">
          <span>💊 Remind <strong>{nameOf(p.id)}</strong> to take their medication today.</span>
          <button className="small" onClick={() => mark(p.id)}>{nameOf(p.id)} has taken it</button>
        </div>
      ))}
    </div>
  );
}

/** Reminds you to start "My fleet" if you skipped it. Stops once anything is filled in. */
export function FleetReminder({ where }: { where: 'home' | 'trip' }) {
  const ps = useTrip(profileStore());
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('srtp:fleetNudge') === '1');
  const id = myProfileId();
  const p = id ? ps.get<Profile>('profile', id) : undefined;
  if (!p || hidden || p.fleetStep !== 'skipped' || p.fleet?.length) return null;
  return (
    <div className="banner">
      🛶 <strong>Finish your profile:</strong> you skipped <em>My fleet</em> (the boats you own). It helps your trips plan boats.{' '}
      <button className="small primary" onClick={() => go('profile')}>Do it now</button>{' '}
      {where === 'trip' && <button className="ghost small" onClick={() => { sessionStorage.setItem('srtp:fleetNudge', '1'); setHidden(true); }}>Later</button>}
    </div>
  );
}

/**
 * v0.184: SRO Gear Lending Library reminders for me: pick up approved gear in the last few days before
 * it's booked from, and return it as the return date gets close (or once it's late).
 */
export function LibraryReminder() {
  const { store, me } = useTripCtx();
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('srtp:libNudge') === '1');
  if (!me || hidden) return null;
  const today = localDate();
  const soon = (d: string, days: number) => !!d && (new Date(d + 'T12:00').getTime() - Date.now()) < days * 86400000;
  const mine = liveLibLoans(store).filter((l) => l.personId === me);
  const pick = mine.filter((l) => l.status === 'Approved' && soon(l.start, 3));
  const ret = mine.filter((l) => l.status === 'Checked out' && soon(l.end, 2));
  if (!pick.length && !ret.length) return null;
  return (
    <div className="banner">
      {ret.map((l) => <div key={l.id}>📦 <strong>{l.end < today ? 'Overdue: return' : 'Return'} {l.item}</strong> to {l.owner || 'its owner'} {l.end < today ? `(it was due ${fmtDay(l.end)})` : `by ${fmtDay(l.end)}`}. SRO Gear Lending Library.</div>)}
      {pick.map((l) => <div key={l.id}>📚 <strong>Pick up {l.item}</strong> from {l.owner || 'its owner'}: booked from {fmtDay(l.start)}.</div>)}
      <div className="row wrap">
        <a className="button small" href={LIB_URL} target="_blank" rel="noreferrer">Open the library</a>
        <button className="ghost small" onClick={() => { sessionStorage.setItem('srtp:libNudge', '1'); setHidden(true); }}>Hide for now</button>
      </div>
    </div>
  );
}
