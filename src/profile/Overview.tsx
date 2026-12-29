/**
 * Profile overview: the paddler card, one call to action, and every topic as a list row that
 * opens in a dialog. Nothing is edited on the page itself, so it stays short and scannable.
 */
import { go } from '../lib/useHash';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { getStore, knownTrips } from '../lib/store';
import { deviceLink, kitItems, encodeProfile, missingCore, profileLink, skillSummary, trainingList, type Profile } from '../lib/profile';
import { MY_GEAR } from '../data/myGear';
import { Avatar } from '../components/Avatar';
import { FleetList, useSharedBoats } from '../components/Fleet';
import { EditIcon } from '../components/ui';
import { SURVEY_QS, surveyProgress } from '../data/paddlerSurvey';
import { ROLES, TRIP_PREFS } from '../data/profile';
import { ProfileCard } from '../components/ProfileCard';
import { CoreProfileSummary } from '../components/ProfileCore';
import { Dialog, LinearProgress, Menu } from '../components/m3';
import { ConnectButton } from './extras';
import { vehicleLabel, trailerLabel } from '../components/Vehicles';
import { GROUP_LABELS, REQUIRED, TOPICS, type SetProfile, type Topic } from './sections';

export function ProfileOverview({ id, p, set, editable, onSetup }: { id: string; p: Profile; set: SetProfile; editable: boolean; onSetup: (step: number) => void }) {
  // The bell's "Email notification settings" link lands here with the Notifications topic open.
  const [open, setOpen] = useState<Topic | null>(() => {
    const t = sessionStorage.getItem('srtp:openTopic');
    if (!t) return null;
    sessionStorage.removeItem('srtp:openTopic');
    return TOPICS.find((x) => x.id === t) || null;
  });
  const [toast, setToast] = useState('');
  // Boats other owners have shared with this paddler (v0.77).
  useSharedBoats(editable ? id : '', p, set);
  const left = missingCore(p).length;
  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(''), 2600); };

  const share = async () => {
    const url = profileLink(id, p);
    if (navigator.share) {
      try { await navigator.share({ title: `${p.name}'s paddler profile`, url }); return; } catch { /* fall back to copying */ }
    }
    await navigator.clipboard?.writeText(url);
    flash('Profile link copied');
  };

  const firstIncomplete = REQUIRED.findIndex((t) => t.missing!(p).length);
  const [card, setCard] = useState(false);
  const menu = editable ? [
    { label: 'Show my paddler card', onSelect: () => setCard(true) },
    { label: 'Copy profile code', onSelect: async () => { await navigator.clipboard?.writeText(encodeProfile(id, p)); flash('Profile code copied'); } },
    { label: 'Use on another device', onSelect: async () => { await navigator.clipboard?.writeText(deviceLink(id, p)); flash('Private device link copied. Open it on your other phone or computer.'); } },
  ] : [{ label: 'Show paddler card', onSelect: () => setCard(true) }];
  const topics = editable ? TOPICS : TOPICS.filter((t) => PUBLIC_TOPICS.includes(t.id));
  const groups = (['required', 'gear', 'trips', 'people'] as const).map((g) => ({ g, items: topics.filter((t) => t.group === g) })).filter((x) => x.items.length);
  const certs = trainingList(p).reduce((k, g) => k + g.items.filter((i) => !i.expired).length, 0);
  const since = (p.created || p.savedAt || p.updated || '').slice(0, 4);

  return (
    <div className="profile-overview v2">
      <header className="prof-head">
        <div className="ph-photo">
          <Avatar name={p.name} photo={p.photo} size={96} />
          {editable && <button className="icon-btn ph-photo-edit" aria-label="Change photo and contact details" title="Edit" onClick={() => setOpen(TOPICS[0])}><EditIcon /></button>}
        </div>
        <div className="ph-text">
          <h1>{p.name}</h1>
          <p className="ph-sub">{[since && `Member since ${since}`, skillSummary(p)].filter(Boolean).join(' · ') || 'Split Rock paddler'}</p>
          <span className={'tag ' + (left ? 'warn' : 'ok')}>{left ? `${left} answer${left === 1 ? '' : 's'} to finish` : 'Trip ready'}</span>
        </div>
        <div className="ph-actions">
          {editable ? <button type="button" className="tonal" onClick={share}>Share profile</button> : <ConnectButton id={id} name={p.name} />}
          <Menu label="More profile actions" items={menu} />
        </div>
      </header>

      {editable && <RestoreFromTrips id={id} p={p} set={set} />}

      {editable && (left > 0 ? (
        <section className="card callout">
          <h2>Finish setting up</h2>
          <p className="ask-help">{left} answer{left === 1 ? '' : 's'} still needed before you can join a trip.</p>
          <LinearProgress value={100 * (1 - Math.min(left, 24) / 24)} label="Required answers done" />
          <button type="button" className="filled" onClick={() => onSetup(Math.max(0, firstIncomplete))}>Continue setup</button>
        </section>
      ) : surveyProgress(p.survey) < SURVEY_QS.length ? (
        <section className="card callout soft">
          <h2>Take the paddler survey</h2>
          <p className="ask-help">About 5 minutes. It tailors trip suggestions to how you like to paddle.</p>
          <button type="button" className="tonal" onClick={() => setOpen(TOPICS.find((t) => t.id === 'survey')!)}>{surveyProgress(p.survey) ? 'Continue the survey' : 'Start the survey'}</button>
        </section>
      ) : null)}

      {!editable && <p className="ask-help">To add {p.name.split(' ')[0]} to a trip, open the trip's Crew page and choose "Add from profile".</p>}

      {groups.map(({ g, items }) => (
        <section key={g} className="prof-group" aria-label={GROUP_LABELS[g]}>
          <h2 className="prof-group-h">{GROUP_LABELS[g]}</h2>
          <div className="prof-grid">
            {items.map((t) => {
              const miss = editable ? t.missing?.(p) || [] : [];
              return (
                <ProfSec key={t.id} wide={t.id === 'history'} closed={t.id === 'repairkit'} title={t.title} icon={t.icon}
                  extra={<>{miss.length > 0 && <span className="tag warn">{miss.length} left</span>}{editable && <button className="icon-btn edit-ic" aria-label={`Edit ${t.title}`} title="Edit" onClick={() => (t.id === 'gearlib' ? go('gear-library') : t.id === 'fleet' ? go('boats') : setOpen(t))}><EditIcon /></button>}</>}>
                  <TopicBody t={t} id={id} p={p} owner={editable} onEdit={() => setOpen(t)} />
                </ProfSec>
              );
            })}
          </div>
        </section>
      ))}

      {editable && <p className="ask-help center">Your answers are copied into each trip you join and kept up to date there.</p>}

      {open && (
        <Dialog open onClose={() => setOpen(null)} title={open.title} supporting={open.id === 'survey' && surveyProgress(p.survey) === SURVEY_QS.length ? undefined : open.intro} wide={open.required || open.id === 'survey' || open.id === 'fleet'}>
          <open.Form id={id} p={p} set={set} />
        </Dialog>
      )}
      <Dialog open={card} onClose={() => setCard(false)} title="Paddler card"><ProfileCard id={id} p={p} /></Dialog>
      {toast && <div className="snackbar" role="status">{toast}</div>}
    </div>
  );
}

/**
 * One profile card that folds up (v0.108.5). Cards with nothing in them start closed; the rest start
 * open. The cards flow in columns, so a short card doesn't leave a big empty space beside a tall one.
 */
function ProfSec({ title, icon, extra, wide, closed, children }: { title: string; icon: string; extra: ReactNode; wide?: boolean; closed?: boolean; children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(!closed);
  useLayoutEffect(() => {
    // Empty: it says "Not filled in yet" and has nothing to press (My boats keeps its Add button showing).
    const b = body.current;
    if (b && b.querySelector('.ps-empty') && !b.querySelector('button, a')) setOpen(false);
  }, []);
  return (
    <article className={'card prof-sec' + (wide ? ' wide' : '') + (open ? '' : ' closed')}>
      <div className="ps-head">
        <h3>
          <button type="button" className="ps-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="ps-ic" aria-hidden="true">{icon}</span>{title}<span className="ps-chev" aria-hidden="true">▾</span>
          </button>
        </h3>
        {extra}
      </div>
      <div className="ps-body" ref={body} hidden={!open}>{children}</div>
    </article>
  );
}

/** Topics anyone can see on someone else's profile. Contact, health and settings stay private. */
const PUBLIC_TOPICS = ['paddling', 'training', 'gearlib', 'fleet', 'repairkit', 'roles', 'interests', 'prefs', 'history'];

function Stat({ n, label }: { n: number; label: string }) {
  return <div className="ps-stat" role="listitem"><strong>{n}</strong><span>{label}</span></div>;
}

/** What a topic says, laid out for reading. */
function TopicBody({ t, id, p, owner, onEdit }: { t: Topic; id: string; p: Profile; owner: boolean; onEdit?: () => void }) {
  const empty = <p className="muted ps-empty">{owner ? 'Not filled in yet.' : 'Not shared.'}</p>;
  switch (t.id) {
    case 'contact':
      return (
        <dl className="ps-dl">
          <dt>Email</dt><dd>{p.email || '—'}</dd>
          <dt>Phone</dt><dd>{p.phone || '—'}</dd>
          <dt>Emergency contact</dt><dd>{p.emergencyName ? [p.emergencyName, p.emergencyPhone].filter(Boolean).join(' · ') : '—'}</dd>
        </dl>
      );
    case 'paddling':
      return <CoreProfileSummary p={p} bare />;
    case 'training': {
      const tr = trainingList(p).filter((g) => g.items.length);
      if (!tr.length) return p.swim ? <p className="muted ps-empty">No certificates added.</p> : empty;
      return <div className="chips">{tr.flatMap((g) => g.items).map((i) => <span key={i.label} className={'chip static' + (i.expired ? ' expired' : '')}>{i.label}{i.expired ? ' (expired)' : ''}</span>)}</div>;
    }
    case 'health':
      return <p className={/^Not filled in yet/.test(t.summary(p)) ? 'ps-empty' : ''}><span className="tag">Private</span> <span className="small muted">{t.summary(p)}</span></p>;
    case 'mygear': {
      const yes = MY_GEAR.filter((g) => p.myGear?.[g.id] === 'yes');
      return yes.length ? <div className="chips">{yes.map((g) => <span key={g.id} className="chip static">{g.id === 'pfd' && p.rescuePfd === 'yes' ? 'Rescue PFD' : g.label.replace(/ \(.*\)/, '')}</span>)}</div> : empty;
    }
    case 'fleet':
      // v0.154: like the gear library, a summary and a button to the boats page (others still see the list).
      if (!owner) return (p.fleet || []).length ? (
        <div className="gl-summary">
          <FleetList p={p} owner={owner} onEdit={onEdit} />
          <button type="button" className="tonal small" onClick={() => go(`boats/${id}`)}>Browse {(p.name || '').split(' ')[0] || 'their'}’s boats</button>
        </div>
      ) : <FleetList p={p} owner={owner} onEdit={onEdit} />;
      {
        const nb = (p.fleet || []).length;
        return (
          <div className="gl-summary">
            <p className={nb ? '' : 'muted'}>{nb ? `${nb} boat${nb === 1 ? '' : 's'}` : 'No boats yet'}</p>
            <button type="button" className="tonal small" onClick={() => go('boats')}>Open my boat list</button>
          </div>
        );
      }
    case 'roles': {
      const roles = (p.roles || []).map((r) => ROLES.find((x) => x.id === r)?.label || r);
      return roles.length ? <div className="chips">{roles.map((r) => <span key={r} className="chip static">{r}</span>)}</div> : empty;
    }
    case 'repairkit': {
      // Its card starts closed (v0.152): the list can be long.
      const xs = kitItems(p);
      return xs.length ? <ul className="ps-list">{xs.map((x, i) => <li key={i}>{x}</li>)}</ul> : empty;
    }
    case 'vehicles': {
      // v0.152: each vehicle and trailer by name, not just how many.
      const vs = p.vehicles || [];
      const ts = p.trailers || [];
      if (!vs.length && !ts.length) return empty;
      return (
        <ul className="ps-list ps-vehicles">
          {vs.map((v) => <li key={v.id}><span aria-hidden="true">🚙︎</span> {vehicleLabel(v)}<span className="muted small">{[v.passengers != null && `${v.passengers} passenger${v.passengers === 1 ? '' : 's'}`, v.roofBoats ? `${v.roofBoats} boat${v.roofBoats === 1 ? '' : 's'} on the roof` : '', v.canTow === 'yes' && 'can tow'].filter(Boolean).map((x) => ' · ' + x).join('')}</span></li>)}
          {ts.map((t) => <li key={t.id}><span aria-hidden="true">🛻︎</span> {trailerLabel(t, p.name)}<span className="muted small">{t.boats ? ` · ${t.boats} boat${t.boats === 1 ? '' : 's'}` : ''}{t.lend ? ' · willing to lend' : ''}</span></li>)}
        </ul>
      );
    }
    case 'interests': {
      const xs = p.interests || [];
      return xs.length ? <div className="chips">{xs.map((r) => <span key={r} className="chip static">{r}</span>)}</div> : empty;
    }
    case 'prefs': {
      const prefs = TRIP_PREFS.filter((x) => p.prefs?.[x.id]);
      return prefs.length ? <dl className="ps-dl">{prefs.map((x) => <Fragment key={x.id}><dt>{x.label}</dt><dd>{p.prefs![x.id]}</dd></Fragment>)}</dl> : empty;
    }
    case 'gearlib': {
      // v0.138: the gear library has its own page, with room to work.
      const n = p.gearLib?.items?.length || 0;
      return (
        <div className="gl-summary">
          {p.gearLibDrive ? <p>Kept in {owner ? 'your' : 'their'} Google Drive</p> : <p className={n ? '' : 'muted'}>{n ? `${n} item${n === 1 ? '' : 's'} in ${new Set(p.gearLib!.items.map((i) => i.cat)).size} categor${new Set(p.gearLib!.items.map((i) => i.cat)).size === 1 ? 'y' : 'ies'}` : 'Empty'}</p>}
          {owner && <button type="button" className="tonal small" onClick={() => go('gear-library')}>Open my gear library</button>}
          {!owner && (p.gearLib?.items?.length || 0) > 0 && !p.gearLibDrive && <button type="button" className="tonal small" onClick={() => go(`gear-library/${id}`)}>Browse {(p.name || '').split(' ')[0] || 'their'}’s gear library</button>}
        </div>
      );
    }
    case 'history': {
      const trips = [...(p.trips || [])].sort((a, b) => (b.dates || '').localeCompare(a.dates || ''));
      return trips.length ? <ul className="ps-list">{trips.slice(0, 8).map((x, i) => <li key={i}><strong>{x.name}</strong>{x.river || x.dates ? <span className="muted small"> · {[x.river, x.dates].filter(Boolean).join(' · ')}</span> : null}</li>)}{trips.length > 8 && <li className="muted small">and {trips.length - 8} more</li>}</ul> : empty;
    }
    default: {
      const text = t.summary(p);
      return /^(Not filled in yet|Not started|None added|None ticked|None picked|Nothing offered|0 )/.test(text) ? empty : <p>{text}</p>;
    }
  }
  void id;
}



/**
 * Recovering details after a sign-in bug wiped profiles down to name, email and photo (v0.72).
 * Each trip keeps a copy of its paddlers' contact details, photo and boats; if a trip still has
 * something this profile is missing, offer to bring it back. Only empty answers are filled in.
 */
const RESTORABLE: { key: keyof Profile; label: string }[] = [
  { key: 'phone', label: 'phone' }, { key: 'address', label: 'address' },
  { key: 'emergencyName', label: 'emergency contact' }, { key: 'emergencyRelation', label: '' }, { key: 'emergencyPhone', label: '' }, { key: 'emergencyEmail', label: '' },
  { key: 'fleet', label: 'boats' }, { key: 'vehicles', label: 'vehicles' }, { key: 'trailers', label: '' },
];
const isGooglePhoto = (u?: string) => !u || /googleusercontent\.com/.test(u);
function RestoreFromTrips({ id, p, set }: { id: string; p: Profile; set: SetProfile }) {
  const [, setTick] = useState(0);
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem('srtp:restoreDone:' + id) === '1');
  useEffect(() => {
    const stores = knownTrips().map((t) => getStore(t.id));
    const offs = stores.map((st) => st.subscribe(() => setTick((n) => n + 1)));
    return () => offs.forEach((off) => off());
  }, []);
  if (dismissed) return null;
  const email = (p.email || '').trim().toLowerCase();
  const patch: Record<string, unknown> = {};
  const from: string[] = [];
  for (const t of knownTrips()) {
    const ppl = getStore(t.id).list<Record<string, unknown>>('person');
    const nm = (p.name || '').trim().toLowerCase();
    const me = ppl.find((x) => x.profileId === id)
      || ppl.find((x) => !!email && String(x.email || '').trim().toLowerCase() === email)
      || ppl.find((x) => !x.profileId && !!nm && String(x.name || '').trim().toLowerCase() === nm);
    if (!me) continue;
    let used = false;
    for (const { key } of RESTORABLE) {
      const cur = (p as Record<string, unknown>)[key];
      const val = me[key];
      const empty = cur == null || cur === '' || (Array.isArray(cur) && !cur.length);
      const has = val != null && val !== '' && !(Array.isArray(val) && !val.length);
      if (empty && has && patch[key] === undefined) { patch[key] = val; used = true; }
    }
    if (isGooglePhoto(p.photo) && typeof me.photo === 'string' && !isGooglePhoto(me.photo) && !patch.photo) { patch.photo = me.photo; used = true; }
    if (used) from.push(t.name);
  }
  const keys = Object.keys(patch);
  if (!keys.length) return null;
  const what = [...new Set(RESTORABLE.filter((r) => keys.includes(r.key) && r.label).map((r) => r.label).concat(patch.photo ? ['photo'] : []))];
  const done = () => { sessionStorage.setItem('srtp:restoreDone:' + id, '1'); setDismissed(true); };
  return (
    <section className="card restore-card">
      <h3>Bring back your details?</h3>
      <p className="small">Your trip {from.length === 1 ? 'entry' : 'entries'} ({from.join(', ')}) still {from.length === 1 ? 'has' : 'have'} your {what.join(', ')}, which {what.length === 1 ? 'is' : 'are'} missing from this profile. Only empty answers will be filled in.</p>
      <div className="row wrap">
        <button className="filled" onClick={() => { set(patch as Partial<Profile>); done(); }}>Restore them</button>
        <button className="text-btn" onClick={done}>No thanks</button>
      </div>
    </section>
  );
}
