import { useEffect, useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { authOn } from '../lib/auth';
import { inviteLink, listInvites, makeInvite, revokeInvite, useCrewList, useMyRole, type Invite, type Member, type TripRole } from '../lib/membership';
import { ago } from '../lib/live';
import { Avatar } from './Avatar';
import { Dialog } from './m3';

/** Requests to join, shown to trip leaders on the Roster page (v0.27; roles moved into the roster in v0.49). */
export function JoinRequests() {
  const { tripId } = useTripCtx();
  const role = useMyRole(tripId);
  const crew = useCrewList(tripId, authOn && role === 'leader');
  if (!authOn || role !== 'leader') return null;
  return <Requests members={(crew.members || []).filter((m) => m.role === 'pending')} decide={crew.decide} />;
}

function Requests({ members, decide }: { members: Member[]; decide: (mid: string, ok: boolean) => Promise<unknown> }) {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  if (!members.length) return null;
  const answer = async (mid: string, ok: boolean) => {
    setBusy(mid + ok);
    setErr('');
    try { await decide(mid, ok); } catch (e) { setErr(String((e as Error).message || e)); } finally { setBusy(''); }
  };
  return (
    <section className="card requests" aria-label="Requests to join">
      <div className="dc-head"><h2>Requests to join</h2><span className="tag warn">{members.length}</span></div>
      <ul className="req-list">
        {members.map((m) => (
          <li key={m.mid}>
            <Avatar name={m.name} size={40} />
            <div className="req-who">
              <strong>{m.name}</strong>
              <span className="small muted">{m.email}{m.requestedAt ? ` · asked ${ago(m.requestedAt)}` : ''}</span>
              {m.note && <p className="req-note">"{m.note}"</p>}
            </div>
            <div className="req-act">
              <button className="text-btn" disabled={!!busy} onClick={() => answer(m.mid, false)}>Decline</button>
              <button className="filled" disabled={!!busy} onClick={() => answer(m.mid, true)}>{busy === m.mid + 'true' ? 'Approving…' : 'Approve'}</button>
            </div>
          </li>
        ))}
      </ul>
      {err && <p className="warn small">{err}</p>}
    </section>
  );
}

export function InviteLinks({ bare }: { bare?: boolean } = {}) {
  const { tripId, meta } = useTripCtx();
  const [list, setList] = useState<Invite[] | null>(null);
  const [days, setDays] = useState(14);
  const [made, setMade] = useState('');
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => { listInvites(tripId).then(setList).catch(() => setList([])); }, [tripId]);
  const make = async () => {
    setErr('');
    try {
      const j = await makeInvite(tripId, days);
      setMade(inviteLink(tripId, j.token));
      setList(j.invites);
      setCopied(false);
    } catch (e) { setErr(String((e as Error).message || e)); }
  };
  const copy = async () => { await navigator.clipboard?.writeText(made); setCopied(true); };
  const share = async () => {
    try { await navigator.share({ title: meta.name, text: `Join ${meta.name} on the Split Rock Trip planner`, url: made }); } catch { copy(); }
  };
  return (
    <section className={(bare ? '' : 'card ') + 'invites'}>
      <div className="dc-head">
        {bare ? <h3>Invite link</h3> : <h2>Invite link</h2>}
        <span className="spacer" />
        {!!list?.length && <button className="text-btn" onClick={() => setOpen(true)}>{list.length} active</button>}
      </div>
      <p className="muted small">Anyone who opens this link and signs in joins the trip straight away, with no approval needed. Send it only to people you want on the trip.</p>
      {made ? (
        <div className="invite-made">
          <input readOnly value={made} onFocus={(e) => e.target.select()} aria-label="Invite link" />
          <div className="row wrap">
            <button className="filled" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
            {'share' in navigator && <button className="tonal" onClick={share}>Share</button>}
            <button className="text-btn" onClick={() => setMade('')}>Done</button>
          </div>
        </div>
      ) : (
        <div className="row wrap invite-make">
          <label className="field inline"><span className="field-label">Works for</span>
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={1}>1 day</option><option value={7}>1 week</option><option value={14}>2 weeks</option><option value={30}>30 days</option><option value={90}>90 days</option>
            </select>
          </label>
          <button className="tonal" onClick={make}>Make an invite link</button>
        </div>
      )}
      {err && <p className="warn small">{err}</p>}
      <Dialog open={open} onClose={() => setOpen(false)} title="Active invite links" supporting="Turning a link off stops it working. People who already joined stay on the trip.">
        <ul className="inv-list">
          {(list || []).map((i) => (
            <li key={i.id}>
              <div><strong>Made by {i.createdBy}</strong><span className="small muted"> {ago(i.createdAt)} · works until {new Date(i.expires).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · used {i.uses} time{i.uses === 1 ? '' : 's'}</span></div>
              <button className="text-btn danger" onClick={async () => setList(await revokeInvite(tripId, i.id))}>Turn off</button>
            </li>
          ))}
          {!list?.length && <li className="muted">No active links.</li>}
        </ul>
      </Dialog>
    </section>
  );
}

export const ROLE_LABEL: Record<string, string> = { leader: 'Leader', editor: 'Editor', member: 'Member', observer: 'Observer' };
const ROLE_HELP: [TripRole, string, string][] = [
  ['leader', 'Trip leader', 'Leads the actual trip. Approves requests, invites people, sets roles and can change anything in the planner.'],
  ['editor', 'Editor', 'Full editing rights in the planner (set-up, decisions, announcements and the rest), without leading the trip.'],
  ['member', 'Member', 'Part of the trip. Fills in their own answers and helps plan.'],
];

/** A trip leader changes someone's role, or takes them off the trip (v0.49: Leader, Editor or Member). */
export function RoleDialog({ member, onClose, setRole }: { member: Member | null; onClose: () => void; setRole: (mid: string, r: TripRole) => Promise<unknown> }) {
  const [err, setErr] = useState('');
  const [removing, setRemoving] = useState<Member | null>(null);
  const change = async (m: Member, r: TripRole) => {
    setErr('');
    try { await setRole(m.mid, r); return true; } catch (e) { setErr(String((e as Error).message || e)); return false; }
  };
  return (
    <>
      <Dialog open={!!member} onClose={onClose} title={member ? `${member.name.split(' ')[0]}'s role` : ''}>
        {member && (
          <div className="radios">
            {ROLE_HELP.map(([v, l, d]) => (
              <label key={v} className={'radio' + (member.role === v ? ' on' : '')}>
                <input type="radio" name="role" checked={member.role === v} onChange={async () => { if (await change(member, v)) onClose(); }} />
                <span><strong>{l}</strong><br /><span className="muted small">{d}</span></span>
              </label>
            ))}
            {err && <p className="warn small">{err}</p>}
            <button type="button" className="text-btn danger" onClick={() => { setRemoving(member); onClose(); }}>Take away their access</button>
          </div>
        )}
      </Dialog>
      <Dialog open={!!removing} onClose={() => setRemoving(null)} title={`Take away ${removing?.name.split(' ')[0]}'s access?`} actionLabel="Take away access" action={async () => { if (removing) await change(removing, 'removed'); setRemoving(null); }}>
        {/* v0.197.2: this locks their Google account out of the trip. It was easy to mistake for tidying the roster. */}
        <p>{removing?.name.split(' ')[0]} won't be able to open the trip any more, on any device, until a leader lets them back in.</p>
        <p className="muted small">Only tidying the roster (for example a name listed twice)? Use the status icon beside their name instead; that doesn't touch their access.</p>
      </Dialog>
    </>
  );
}
