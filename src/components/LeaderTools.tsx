import { EditIcon } from './ui';
import { useEffect, useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { authOn } from '../lib/auth';
import { inviteLink, listInvites, makeInvite, revokeInvite, useCrewList, useMyRole, type Invite, type Member } from '../lib/membership';
import { ago } from '../lib/live';
import { Avatar } from './Avatar';
import { Dialog } from './m3';

/**
 * Trip leaders' tools on the Crew page (v0.27): requests to join, invite links that approve
 * whoever uses them, and who leads the trip.
 */
export function LeaderTools() {
  const { tripId } = useTripCtx();
  const role = useMyRole(tripId);
  const leader = role === 'leader';
  const crew = useCrewList(tripId, authOn && role !== 'open');
  if (!authOn || role === 'open') return null;
  const members = crew.members || [];
  const leaders = members.filter((m) => m.role === 'leader');
  if (!leader) {
    return leaders.length ? (
      <section className="card leaders-line">
        <span className="small muted">Trip leaders</span>
        <span className="lead-names">{leaders.map((l) => <span key={l.mid} className="chip static">{l.name}</span>)}</span>
      </section>
    ) : null;
  }
  return (
    <>
      <Requests members={members.filter((m) => m.role === 'pending')} decide={crew.decide} />
      <Leaders members={members.filter((m) => m.role === 'leader' || m.role === 'member')} me={crew.me} setRole={crew.setRole} />
    </>
  );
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

function InviteLinks() {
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
    <section className="card invites">
      <div className="dc-head">
        <h2>Invite link</h2>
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

function Leaders({ members, me, setRole }: { members: Member[]; me: string; setRole: (mid: string, r: 'leader' | 'member' | 'removed') => Promise<unknown> }) {
  const { people } = useTripCtx();
  const [err, setErr] = useState('');
  const [removing, setRemoving] = useState<Member | null>(null);
  const [editing, setEditing] = useState<Member | null>(null);
  const onCrew = (m: Member) => people.some((p) => (p as { profileId?: string }).profileId && (p as { profileId?: string }).profileId === m.profileId);
  const change = async (m: Member, r: 'leader' | 'member' | 'removed') => {
    setErr('');
    try { await setRole(m.mid, r); } catch (e) { setErr(String((e as Error).message || e)); }
  };
  const sorted = [...members].sort((a, b) => Number(b.role === 'leader') - Number(a.role === 'leader') || a.name.localeCompare(b.name));
  return (
    <section className="card leaders">
      <div className="dc-head"><h2>Leaders and access</h2></div>
      <p className="muted small">Leaders approve requests, make invite links and can change anything on the trip. Whoever started the trip is the first leader.</p>
      <ul className="lead-list">
        {sorted.map((m) => (
          <li key={m.mid}>
            <Avatar name={m.name} size={36} />
            <div className="lead-who">
              <strong>{m.name}{m.mid === me && <span className="tag ok">You</span>}</strong>
              <span className="small muted">{m.email}{!onCrew(m) ? ' · not on the crew list yet' : ''}</span>
            </div>
            <span className={'rolepill' + (m.role === 'leader' ? ' lead' : '')}>{m.role === 'leader' ? 'Leader' : 'Member'}</span>
            <button type="button" className="icon-btn sm" aria-label={`Change ${m.name}'s role`} title="Change role" onClick={() => setEditing(m)}><EditIcon /></button>
          </li>
        ))}
      </ul>
      {err && <p className="warn small">{err}</p>}
      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing ? `${editing.name.split(' ')[0]}'s role` : ''}>
        {editing && (
          <div className="radios">
            {([['leader', 'Leader', 'Approves requests, invites people and can change anything on the trip.'], ['member', 'Member', 'Part of the trip. Can fill in their own answers and help plan.']] as const).map(([v, l, d]) => (
              <label key={v} className={'radio' + (editing.role === v ? ' on' : '')}>
                <input type="radio" name="role" checked={editing.role === v} onChange={() => { change(editing, v); setEditing(null); }} />
                <span><strong>{l}</strong><br /><span className="muted small">{d}</span></span>
              </label>
            ))}
            <button type="button" className="text-btn danger" onClick={() => { setRemoving(editing); setEditing(null); }}>Remove from the trip</button>
          </div>
        )}
      </Dialog>
      <Dialog open={!!removing} onClose={() => setRemoving(null)} title={`Remove ${removing?.name.split(' ')[0]} from the trip?`} actionLabel="Remove" action={async () => { if (removing) await change(removing, 'removed'); setRemoving(null); }}>
        <p>They won't be able to open the trip any more. Their entry on the crew list stays until someone removes it there.</p>
      </Dialog>
    </section>
  );
}
