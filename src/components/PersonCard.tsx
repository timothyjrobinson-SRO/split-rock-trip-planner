import { useEffect, useState, type ReactNode } from 'react';
import { useTripCtx } from '../lib/trip';
import { profileStore, type Profile } from '../lib/profile';
import { useTrip } from '../lib/store';
import { go } from '../lib/useHash';
import { ago } from '../lib/live';
import { Avatar } from './Avatar';
import { Dialog } from './m3';

/**
 * Contact pop-up (v0.24): tap a paddler's name or photo to see their email, phone and when they
 * last used the trip, with a link to their full profile.
 */

type Seen = { at: string };

/** Notes that this person has the trip open, at most every ten minutes. */
export function useTrackSeen() {
  const { store, me } = useTripCtx();
  useEffect(() => {
    if (!me) return;
    const mark = () => {
      if (document.visibilityState === 'hidden') return;
      const cur = store.get<Seen>('seen', me);
      if (!cur || Date.now() - new Date(cur.at).getTime() > 10 * 60000) store.put('seen', me, { at: new Date().toISOString() });
    };
    mark();
    document.addEventListener('visibilitychange', mark);
    const t = setInterval(mark, 5 * 60000);
    return () => { document.removeEventListener('visibilitychange', mark); clearInterval(t); };
  }, [me, store]);
}

type P = { id: string; name: string; phone?: string; email?: string; role?: string; profileId?: string; photo?: string };

export function PersonButton({ person, size = 34, children }: { person: P; size?: number; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="person-btn" onClick={() => setOpen(true)} aria-label={`Contact details for ${person.name}`}>
        <Avatar name={person.name} photo={person.photo} size={size} />
        {children ?? <strong>{person.name}</strong>}
      </button>
      <PersonDialog person={person} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function PersonDialog({ person, open, onClose }: { person: P; open: boolean; onClose: () => void }) {
  const { store, me, meta } = useTripCtx();
  const ps = useTrip(profileStore());
  const prof = person.profileId ? ps.get<Profile>('profile', person.profileId) : undefined;
  const email = person.email || prof?.email;
  const phone = person.phone || prof?.phone;
  const seen = store.get<Seen>('seen', person.id)?.at;
  const tel = phone?.replace(/[^\d+]/g, '');
  const role = person.id === meta.plannerId ? 'Trip leader' : person.role;
  return (
    <Dialog open={open} onClose={onClose} title="Contact details">
      <div className="pcard">
        <div className="pcard-head">
          <Avatar name={person.name} photo={person.photo || prof?.photo} size={72} />
          <div>
            <h3>{person.name}{person.id === me && <span className="tag ok">You</span>}</h3>
            {role && <p className="small muted">{role}</p>}
          </div>
        </div>
        <dl className="pcard-list">
          <dt>Email</dt>
          <dd>{email ? <a href={`mailto:${email}`}>{email}</a> : <span className="muted">Not shared</span>}</dd>
          <dt>Phone</dt>
          <dd>{phone ? <><a href={`tel:${tel}`}>{phone}</a> <a className="small" href={`sms:${tel}`}>Text</a></> : <span className="muted">Not shared</span>}</dd>
          <dt>Last active</dt>
          <dd>{seen ? <span title={new Date(seen).toLocaleString()}>{ago(seen)}</span> : <span className="muted">Not yet on this trip</span>}</dd>
        </dl>
        {person.profileId ? (
          <button className="tonal" onClick={() => { onClose(); go(`profile/${person.profileId}`); }}>See profile</button>
        ) : <p className="small muted">{person.name.split(' ')[0]} doesn't have a paddler profile yet.</p>}
      </div>
    </Dialog>
  );
}
