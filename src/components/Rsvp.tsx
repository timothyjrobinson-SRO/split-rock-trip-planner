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

/** The status icon from the home page roster card (v0.182): ✓ confirmed, ? not decided, ✉ invited, ✕ declined. */
export const RS_ICON: Record<Rs, string> = { yes: '✓', tbd: '?', invited: '✉', no: '✕' };
export const rsLabel = (st: Rs) => (st === 'tbd' ? 'Not decided yet' : RS_TEXT[st]);

/**
 * compact: the status only (the home page card). icon (v0.182, the Roster page): the status icon; tap it
 * to change your own, or (trip leaders) anyone's. onRemove adds "Remove from the trip" to that window.
 */
export function RsvpControl({ person, compact, icon, onRemove }: { person: P; compact?: boolean; icon?: boolean; onRemove?: () => void }) {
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
    // v0.205.13: "Not decided" is saved as 'maybe', not left blank: a blank answer counts the trip's
    // planner as confirmed, so the planner could never take their own confirmation back.
    store.patch('person', person.id, { rsvp: v === 'yes' ? 'yes' : 'maybe', committed: v === 'yes', rsvpBy: me || undefined });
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
  const [sureRemove, setSureRemove] = useState(false);
  if (icon) {
    const ic = <span className={'tp-st st-' + st} aria-hidden="true">{RS_ICON[st]}</span>;
    if (!canSet) return <span className="rsvp-icon" role="img" aria-label={rsLabel(st)} title={rsLabel(st)}>{ic}</span>;
    return (
      <>
        {/* v0.205.21: "Confirm" is only on your own row. Trip leaders change anyone else's with the pencil. */}
        {self
          ? (st === 'tbd' || st === 'invited'
            ? <button type="button" className="rsvp-confirm" aria-label="Confirm that you're coming" title={`${rsLabel(st)} · tap to confirm`} onClick={() => set('yes')}>Confirm</button>
            : <button type="button" className="rsvp-icon can" aria-label={`Your confirmation: ${rsLabel(st)}. Change`} title={`${rsLabel(st)} · tap to change`} onClick={() => { setSureRemove(false); setPick(true); }}>{ic}</button>)
          : <span className="rsvp-lead-ic">
              <span className="rsvp-icon" role="img" aria-label={rsLabel(st)} title={rsLabel(st)}>{ic}</span>
              <button type="button" className="icon-btn sm" aria-label={`Change ${first}'s confirmation`} title="Change their confirmation" onClick={() => { setSureRemove(false); setPick(true); }}><EditIcon /></button>
            </span>}
        <Dialog open={pick} onClose={() => setPick(false)} title={self ? 'Are you coming?' : `Is ${first} coming?`} footer={<>
          {onRemove && !self && <button type="button" className="text-btn danger" onClick={() => setSureRemove(true)}>Remove from the trip</button>}
          <span className="spacer" /><button type="button" className="text-btn" onClick={() => setPick(false)}>Cancel</button>
        </>}>
          <div className="rsvp-pick rsvp-pick-ic">
            {(['yes', 'tbd', 'no'] as const).map((v) => (
              <button key={v} type="button" className={'chip' + ((st === 'invited' ? 'tbd' : st) === v ? ' on' : '')} onClick={() => { setPick(false); set(v); }}>
                <span className={'tp-st st-' + v} aria-hidden="true">{RS_ICON[v]}</span>{RS_TEXT[v]}
              </button>
            ))}
          </div>
          {sureRemove && onRemove && (
            <div className="rsvp-remove">
              <p className="small">Remove {first} from the trip? Their boat seat, tent spot, travel answers and jobs are cleared.</p>
              <div className="row"><button type="button" className="small danger" onClick={() => { setPick(false); onRemove(); }}>Remove {first}</button><button type="button" className="ghost small" onClick={() => setSureRemove(false)}>Keep</button></div>
            </div>
          )}
        </Dialog>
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
      </>
    );
  }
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
