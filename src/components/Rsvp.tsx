/**
 * Confirmation status on the Roster card and the Roster page (v0.79): TBD, Confirmed or Declined.
 * Paddlers set their own; trip leaders (and editors) can set anyone's. Declining for yourself starts
 * a short exit: confirm it, then choose to stay on as a view-only observer or to leave the trip.
 */
import { welcomeIfConfirmed } from '../lib/membership';
import { useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { useIsLeader } from '../pages/Dashboard';
import { leaveTrip } from '../lib/membership';
import { forgetTrip } from '../lib/store';
import { go } from '../lib/useHash';
import { Dialog } from './m3';
import { EditIcon } from './ui';

export type Rs = 'yes' | 'tbd' | 'no' | 'invited';
export const RS_TEXT: Record<Rs, string> = { yes: 'Confirmed', tbd: 'TBD', no: 'Declined', invited: 'Invited' };

type P = { id: string; name: string; rsvp?: 'yes' | 'maybe' | 'no' };

/** The status shown for a paddler: their answer, else the planner counts as confirmed, else invited or TBD. */
export function useRsvpStatus() {
  const { meta, store } = useTripCtx();
  const invites = store.list<{ personId: string; status: string }>('invite');
  return (p: P): Rs =>
    p.rsvp === 'yes' ? 'yes' : p.rsvp === 'no' ? 'no'
      : !p.rsvp && p.id === meta.plannerId ? 'yes'
      : !p.rsvp && invites.some((i) => i.personId === p.id && i.status === 'pending') ? 'invited' : 'tbd';
}

export function RsvpControl({ person, compact }: { person: P; compact?: boolean }) {
  const { store, me, meta, tripId } = useTripCtx();
  const leader = useIsLeader();
  const status = useRsvpStatus();
  const st = status(person);
  const self = person.id === me;
  const canSet = self || leader;
  const [ask, setAsk] = useState<'other' | 'confirm' | 'observe' | null>(null);
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const first = person.name.split(' ')[0];
  const set = (v: 'yes' | 'tbd' | 'no') => {
    if (v === 'no') { setErr(''); setAsk(self ? 'confirm' : 'other'); return; }
    store.patch('person', person.id, { rsvp: v === 'yes' ? 'yes' : undefined, committed: v === 'yes', rsvpBy: me || undefined });
    welcomeIfConfirmed(store, person, v, me);
  };
  const finish = async (observe: boolean) => {
    setBusy(true);
    setErr('');
    try {
      await leaveTrip(tripId, person.id, observe);
      if (observe) location.reload();
      else { forgetTrip(tripId); go(''); }
    } catch (e) {
      setErr(String((e as Error).message || e));
      setBusy(false);
    }
  };
  const label = <span className={'small cw-st rsvp ' + st}>{RS_TEXT[st]}</span>;
  // Your own status is a dropdown. On the Roster card (compact) that's all; on the Roster page
  // leaders change someone else's with a pencil (v0.79.1).
  if (!self && (compact || !canSet)) return label;
  if (!self) {
    return (
      <span className="rsvp-ctl rsvp-lead">
        {label}
        <button type="button" className="icon-btn sm" aria-label={`Change ${first}'s confirmation`} title="Change" onClick={() => setPick(true)}><EditIcon /></button>
        <Dialog open={pick} onClose={() => setPick(false)} title={`Is ${first} coming?`} footer={<>
          <span className="spacer" /><button type="button" className="text-btn" onClick={() => setPick(false)}>Cancel</button>
        </>}>
          <div className="rsvp-pick">
            {(['yes', 'tbd', 'no'] as const).map((v) => (
              <button key={v} type="button" className={'chip' + ((st === 'invited' ? 'tbd' : st) === v ? ' on' : '')} onClick={() => { setPick(false); set(v); }}>{RS_TEXT[v]}</button>
            ))}
          </div>
        </Dialog>
        <Dialog open={ask === 'other'} onClose={() => setAsk(null)} title={`Mark ${first} as declined?`} actionLabel="Mark as declined"
          action={() => { store.patch('person', person.id, { rsvp: 'no', committed: false, rsvpBy: me || undefined }); setAsk(null); }}>
          <p>{first} stays on the trip's crew list as not coming. They can change it themselves.</p>
        </Dialog>
      </span>
    );
  }
  void canSet;
  return (
    <span className={'rsvp-ctl' + (compact ? ' compact' : '')}>
      <select className={'rsvp-sel ' + st} aria-label={self ? 'Are you coming?' : `Is ${first} coming?`} value={st === 'invited' ? 'tbd' : st} onChange={(e) => set(e.target.value as 'yes' | 'tbd' | 'no')}>
        <option value="tbd">{st === 'invited' ? 'Invited (TBD)' : 'TBD'}</option>
        <option value="yes">Confirmed</option>
        <option value="no">Declined</option>
      </select>
      <Dialog open={ask === 'other'} onClose={() => setAsk(null)} title={`Mark ${first} as declined?`} actionLabel="Mark as declined"
        action={() => { store.patch('person', person.id, { rsvp: 'no', committed: false, rsvpBy: me || undefined }); setAsk(null); }}>
        <p>{first} stays on the trip's crew list as not coming. They can change it themselves.</p>
      </Dialog>
      <Dialog open={ask === 'confirm'} onClose={() => setAsk(null)} title="Not coming on this trip?" actionLabel="Yes, I'm not coming" action={() => setAsk('observe')}>
        <p>You're about to decline <strong>{meta.name || 'this trip'}</strong>. You'll come off the crew: seats, tents, meals, gear and tasks won't include you any more.</p>
      </Dialog>
      <Dialog open={ask === 'observe'} onClose={() => !busy && setAsk(null)} title="Keep following along?" footer={<>
        <button type="button" className="text-btn" disabled={busy} onClick={() => finish(false)}>Leave the trip</button>
        <span className="spacer" />
        <button type="button" className="filled" disabled={busy} onClick={() => finish(true)}>Stay as an observer</button>
      </>}>
        <p>You can stay in the app as an <strong>observer</strong>: you'll see how the plans come together, but everything is view only and you won't be listed on the crew.</p>
        <p className="muted small">Or leave the trip, and it comes off your list of trips. A trip leader can add you back either way.</p>
        {err && <p className="warn small">{err}</p>}
      </Dialog>
    </span>
  );
}
