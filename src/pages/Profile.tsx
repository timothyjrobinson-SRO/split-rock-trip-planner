import { PaddlerSurvey } from '../components/PaddlerSurvey';
import { SURVEY_QS, surveyProgress } from '../data/paddlerSurvey';
import { Lending, MyVehicles } from '../components/Vehicles';
import { paddlingPartners } from '../lib/newTrip';
import { Avatar } from '../components/Avatar';
import { useEffect, useState } from 'react';
import { OWNED_GEAR, ROLES, SAT_KINDS, TRIP_PREFS } from '../data/profile';
import { CoreProfileForm, CoreProfileSummary } from '../components/ProfileCore';
import { ProfileCard } from '../components/ProfileCard';
import { Editable, More, Section } from '../components/ui';
import { useTrip } from '../lib/store';
import { decodeProfile, deviceLink, encodeProfile, missingCore, setProfileKey, myProfileId, newProfileId, profileLink, profileStore, setMyProfileId, skillSummary, syncProfileToTrips, trainingList, type Profile } from '../lib/profile';
import { go } from '../lib/useHash';

/** #/profile = my profile (create if none). #/profile/<id>?c=<code> = someone's shared profile. */
export default function ProfilePage({ id: routeId, code, ownKey }: { id?: string; code?: string; ownKey?: string }) {
  const ps = useTrip(profileStore());
  const [mine, setMine] = useState(myProfileId());

  // "My other devices" link: this device becomes one of the profile owner's devices.
  useEffect(() => {
    if (!routeId || !ownKey) return;
    setProfileKey(routeId, ownKey);
    setMyProfileId(routeId);
    setMine(routeId);
    // Drop the key from the address bar so it isn't left in history or copied by accident.
    history.replaceState(null, '', `${location.pathname}${location.search}#/profile`);
  }, [routeId, ownKey]);

  // Opening a shared profile link saves a copy on this device so it can be added to a trip.
  useEffect(() => {
    const d = code ? decodeProfile(code) : null;
    if (!d || d.id !== routeId) return;
    const cur = ps.get<Profile>('profile', d.id);
    if (!cur || (d.p.updated || '') > (cur.updated || '')) ps.put('profile', d.id, d.p);
  }, [code, routeId, ps]);

  const id = routeId || mine;
  const p = id ? ps.get<Profile>('profile', id) : undefined;
  const editable = !!id && id === mine;

  if (!id || (!p && !routeId)) {
    return (
      <Shell>
        <section className="card">
          <h2>Create your paddler profile</h2>
          <p>Everyone needs a profile to take part in a trip. Start with your name; the required questions take about five minutes. Your profile comes with you to every trip you join, and your trips are saved here.</p>
          <NewProfile onCreate={(nid) => setMine(nid)} />
        </section>
        <section className="card">
          <h3>Already have a profile on another device?</h3>
          <ImportMine onDone={(nid) => setMine(nid)} />
        </section>
      </Shell>
    );
  }
  if (!p) return <Shell><section className="card"><p>This profile isn't on this device yet. Ask for their profile link again (it includes the profile).</p></section></Shell>;
  return (
    <Shell>
      <ProfileForm id={id} p={p} editable={editable} />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <header className="topbar">
        <button className="ghost home" onClick={() => (history.length > 1 ? history.back() : go(''))} title="Back">{'←'}</button>
        <div className="title"><strong>Paddler profile</strong></div>
        <button className="ghost small" style={{ color: '#fff' }} onClick={() => go('')}>All trips</button>
      </header>
      <main className="page stack">
        {sessionStorage.getItem('srtp:returnTo') && myProfileId() && (
          <div className="banner join">
            <span>Profile saved as you go. When you're done, head back to the trip to join it.</span>
            <button className="primary small" onClick={() => { const r = sessionStorage.getItem('srtp:returnTo')!; sessionStorage.removeItem('srtp:returnTo'); go(r); }}>Back to the trip</button>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}

function NewProfile({ onCreate }: { onCreate: (id: string) => void }) {
  // Coming from a trip where the planner already added you: start from what they entered.
  const pre = (() => { try { return JSON.parse(sessionStorage.getItem('srtp:prefill') || '{}') as { name?: string; email?: string; phone?: string }; } catch { return {}; } })();
  const [name, setName] = useState(pre.name || '');
  return (
    <div className="row">
      <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
      <button className="primary" disabled={!name.trim()} onClick={() => { const id = newProfileId(); profileStore().put('profile', id, { name: name.trim(), ...(pre.email ? { email: pre.email } : {}), ...(pre.phone ? { phone: pre.phone } : {}), created: new Date().toISOString(), updated: new Date().toISOString() }); sessionStorage.removeItem('srtp:prefill'); setMyProfileId(id); onCreate(id); }}>Start</button>
    </div>
  );
}

function ImportMine({ onDone }: { onDone: (id: string) => void }) {
  const [t, setT] = useState('');
  return (
    <div className="row">
      <input placeholder="Paste your profile link or code" value={t} onChange={(e) => setT(e.target.value)} />
      <button onClick={() => { const d = decodeProfile(t); if (!d) return alert('That doesn’t look like a profile link or code.'); if (d.key) setProfileKey(d.id, d.key); profileStore().put('profile', d.id, d.p); setMyProfileId(d.id); onDone(d.id); }}>Use as my profile</button>
    </div>
  );
}

export function ProfileForm({ id, p, editable }: { id: string; p: Profile; editable: boolean }) {
  const ps = profileStore();
  const set = (part: Partial<Profile>) => {
    const next = { ...ps.get<Profile>('profile', id), ...part, updated: new Date().toISOString() } as Profile;
    next.coreDone = missingCore(next).length === 0;
    ps.put('profile', id, next);
    syncProfileToTrips(id, next);
  };
  const [copied, setCopied] = useState('');
  const copy = async (what: 'link' | 'code' | 'device') => {
    if (what === 'device') {
      await navigator.clipboard?.writeText(deviceLink(id, p));
      setCopied('device');
      setTimeout(() => setCopied(''), 2500);
      return;
    }
    const text = what === 'link' ? profileLink(id, p) : encodeProfile(id, p);
    if (what === 'link' && navigator.share) {
      try { await navigator.share({ title: `${p.name}'s paddler profile`, url: text }); return; } catch { /* copy instead */ }
    }
    await navigator.clipboard?.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(''), 2000);
  };
  const certCount = trainingList(p).reduce((n, g) => n + g.items.length, 0);
  const ro = !editable;
  const field = (label: string, key: keyof Profile, placeholder = '', multiline = false) => (
    <label>
      {label}
      {ro ? <div>{(p[key] as string) || <span className="muted">{'—'}</span>}</div> : <Editable value={(p[key] as string) || ''} placeholder={placeholder} multiline={multiline} onSave={(v) => set({ [key]: v } as any)} />}
    </label>
  );

  const [saved, setSaved] = useState('');
  const save = () => {
    (document.activeElement as HTMLElement | null)?.blur(); // commit the field being typed in
    setTimeout(() => {
      const cur = ps.get<Profile>('profile', id) || p;
      const now = new Date().toISOString();
      set({ savedAt: now, created: cur.created || cur.updated || now });
      const left = missingCore({ ...cur }).length;
      setSaved(left ? `Saved. ${left} required item${left === 1 ? '' : 's'} still to fill in before you can join a trip.` : 'Saved ✓ Your paddler card is up to date.');
      document.getElementById('paddlercard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  return (
    <>
      <div id="paddlercard"><ProfileCard id={id} p={p} /></div>
      {editable && saved && <div className="banner">{saved}</div>}
      {editable && !missingCore(p).length && surveyProgress(p.survey) < SURVEY_QS.length && (
        <div className="banner survey-nudge">
          🧭 <strong>{surveyProgress(p.survey) ? 'Finish' : 'Take'} the paddler survey</strong> ({surveyProgress(p.survey)} of {SURVEY_QS.length} answered, about 5 minutes). It tailors trip suggestions and recommendations to how you like to paddle.{' '}
          <button className="small primary" onClick={() => { const d = document.getElementById('survey-sec') as HTMLDetailsElement | null; if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }}>Go to the survey</button>
        </div>
      )}
      <section className="card">
        <div className="row spread wrap">
          <div>
            <div className="row"><Avatar name={p.name} photo={p.photo} size={56} /><h2>{ro ? p.name : <Editable value={p.name} onSave={(name) => set({ name })} />}</h2></div>
            <p className="muted">
              {[skillSummary(p), p.side && `paddles ${p.side.toLowerCase()} side`, certCount && `${certCount} training certificate${certCount === 1 ? '' : 's'}`, `${(p.trips || []).length} trips`].filter(Boolean).join(' · ')}
            </p>
            <div className="chips">{(p.roles || []).map((r) => { const R = ROLES.find((x) => x.id === r); return <span key={r} className="chip on">{R ? `${R.icon} ${R.label}` : r}</span>; })}</div>
          </div>
          <div className="row wrap">
            <button className="primary small" onClick={() => copy('link')}>{copied === 'link' ? 'Link copied' : 'Share profile'}</button>
          </div>
        </div>
        <More label="Sharing options">
          <div className="row wrap">
            <button className="small" onClick={() => copy('code')}>{copied === 'code' ? 'Code copied' : 'Copy profile code'}</button>
            {editable && <button className="small" onClick={() => copy('device')}>{copied === 'device' ? 'Link copied: open it on your other device' : 'Use my profile on another device'}</button>}
          </div>
          {editable && <p className="muted small">The “another device” link lets that phone or computer edit your profile. Keep it to yourself; don't post it in a group chat.</p>}
          <p className="muted small">A shared profile link includes your contact details, so send it only to people planning trips with you.</p>
        </More>
        {editable && <p className="muted small">Share your profile link with a trip planner, or open a trip and tap “Join with my profile”. Your answers are copied into each trip you join and kept up to date there.</p>}
        {ro && <p className="muted small">You're viewing someone else's profile. To add them to a trip, open the trip's Crew tab and choose “Add from profile”.</p>}
        {ro && <ConnectButton id={id} name={p.name} />}
      </section>

      {editable ? <CoreProfileForm p={p} set={set} /> : <CoreProfileSummary p={p} />}

      <div className="groupdivider"><h2>Optional extras</h2><p className="muted small">Not needed to join a trip, but they help planners match boats, tents, gear and roles.</p></div>

      <Section collapsible icon="🏕️" title="Role on a camping trip" summary={<span className="muted">{(p.roles || []).length ? (p.roles || []).map((r) => ROLES.find((x) => x.id === r)?.label || r).join(', ') : 'None picked'}</span>} lead="Pick any that fit.">
        <div className="roles">
          {ROLES.map((r) => {
            const on = p.roles?.includes(r.id);
            return (
              <button key={r.id} disabled={ro} className={'role' + (on ? ' on' : '')} onClick={() => set({ roles: on ? p.roles!.filter((x) => x !== r.id) : [...(p.roles || []), r.id] })}>
                <span className="ri">{r.icon}</span><strong>{r.label}</strong><span className="small muted">{r.detail}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section collapsible icon="⭐" title="Trip preferences" summary={<span className="muted">{Object.keys(p.prefs || {}).length} of {TRIP_PREFS.length} answered</span>}>
        <table className="tbl">
          <tbody>
            {TRIP_PREFS.map((t) => (
              <tr key={t.id}>
                <td>{t.label}</td>
                <td><div className="chips">{t.options.map((o) => <button key={o} disabled={ro} className={'chip' + (p.prefs?.[t.id] === o ? ' on' : '')} onClick={() => set({ prefs: { ...(p.prefs || {}), [t.id]: o } })}>{o}</button>)}</div></td>
              </tr>
            ))}
          </tbody>
        </table>
        {field('Anything else', 'prefNotes', 'e.g. love fishing, bad knee on long portages', true)}
      </Section>

      <Section collapsible className="wraps" id="survey-sec" icon="🧭" title="Paddler survey" summary={<span className="muted">{surveyProgress(p.survey)} of {SURVEY_QS.length} answered</span>}>
        <PaddlerSurvey p={p} set={set} ro={ro} />
      </Section>

      <Section collapsible icon="⛺" title="Camping gear I own" summary={<span className="muted">{Object.values(p.gear || {}).filter((g) => g.has).length} items ticked</span>} lead="Ticked gear is marked “Have it” on a trip's gear list when you join. Tick “spare” if you can lend one. Whitewater gear is under My whitewater gear.">
        <ul className="gearlist">
          {OWNED_GEAR.map((g) => {
            const v = p.gear?.[g.id] || { has: false };
            const upd = (x: Partial<typeof v>) => set({ gear: { ...(p.gear || {}), [g.id]: { ...v, ...x } } });
            return (
              <li key={g.id} className={v.has ? 's-have' : ''}>
                <label className="check gname"><input type="checkbox" disabled={ro} checked={v.has} onChange={(e) => upd({ has: e.target.checked })} /> <strong>{g.label}</strong></label>
                {v.has && g.id === 'inreach' && (
                  <div className="chips">{SAT_KINDS.map((k) => <button key={k} disabled={ro} className={'chip' + (v.kind === k ? ' on' : '')} onClick={() => upd({ kind: k })}>{k}</button>)}</div>
                )}
                {v.has && g.id === 'tent' && <MyTents p={p} set={set} ro={ro} />}
                {v.has && (
                  <div className="row wrap">
                    {g.id === 'tent' ? null : ro ? <span className="muted small">{v.detail}</span> : <Editable className="detail" value={v.detail || ''} placeholder={g.detailHint || 'Details (optional)'} onSave={(detail) => upd({ detail })} />}
                    <label className="check small"><input type="checkbox" disabled={ro} checked={!!v.spare} onChange={(e) => upd({ spare: e.target.checked })} /> spare to lend</label>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Section>

      {editable && <Section collapsible className="wraps" icon="🚗" title="Vehicles and trailers" summary={<span className="muted">{(p.vehicles || []).length} vehicle{(p.vehicles || []).length === 1 ? '' : 's'}, {(p.trailers || []).length} trailer{(p.trailers || []).length === 1 ? '' : 's'}</span>}><MyVehicles p={p} set={set} /></Section>}
      {editable && <Section collapsible className="wraps" icon="🤝" title="Lending" summary={<span className="muted">Boats and gear you'd lend</span>}><Lending p={p} set={set} /></Section>}
      {editable && <Section collapsible className="wraps" icon="👥" title="Connections" summary={<span className="muted">{(p.connections || []).length} connected</span>}><Connections p={p} set={set} /></Section>}
      <Section collapsible className="wraps" icon="📍" title="Trip history" summary={<span className="muted">{(p.trips || []).length} trip{(p.trips || []).length === 1 ? '' : 's'}</span>}><TripHistory id={id} p={p} editable={editable} set={set} /></Section>

      {editable && (
        <div className="savebar">
          <span className="small muted">{p.savedAt ? `Last saved ${new Date(p.savedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : 'Answers are kept as you go. Save to update your paddler card and your trips.'}</span>
          <button className="primary" onClick={save}>Save profile</button>
        </div>
      )}
    </>
  );
}

/** The tents a paddler owns: name or model and how many it sleeps (v0.17, note 96). */
function MyTents({ p, set, ro }: { p: Profile; set: (x: Partial<Profile>) => void; ro: boolean }) {
  const tents = p.tents || [];
  const upd = (id: string, x: Partial<NonNullable<Profile['tents']>[number]>) => set({ tents: tents.map((t) => (t.id === id ? { ...t, ...x } : t)) });
  return (
    <div className="mytents">
      {tents.map((t, i) => (
        <div key={t.id} className="row wrap tentline">
          <span className="muted">Tent {i + 1}</span>
          <input disabled={ro} value={t.name || ''} placeholder="Make and model, e.g. MSR Elixir 3" onChange={(e) => upd(t.id, { name: e.target.value })} />
          <label className="inline">Sleeps <input disabled={ro} className="tiny" type="number" min={1} value={t.sleeps ?? ''} onChange={(e) => upd(t.id, { sleeps: e.target.value === '' ? undefined : Math.max(1, +e.target.value) })} /></label>
          {!ro && <button className="ghost" aria-label="Take this tent off" onClick={() => set({ tents: tents.filter((x) => x.id !== t.id) })}>✕</button>}
        </div>
      ))}
      {!ro && <button onClick={() => set({ tents: [...tents, { id: 't' + Date.now().toString(36) }] })}>+ Add a tent</button>}
    </div>
  );
}

function TripHistory({ p, editable, set }: { id: string; p: Profile; editable: boolean; set: (x: Partial<Profile>) => void }) {
  const [t, setT] = useState({ name: '', river: '', dates: '' });
  const trips = [...(p.trips || [])].sort((a, b) => (b.dates || '').localeCompare(a.dates || ''));
  return (
    <section className="card">
      <h3>Trips ({trips.length})</h3>
      <ul className="info">
        {trips.map((x, i) => (
          <li key={(x.tripId || x.name) + i}>
            {x.tripId ? <button className="linkish" onClick={() => go(`trip/${x.tripId}/deckplate`)}><strong>{x.name}</strong></button> : <strong>{x.name}</strong>}
            <span className="muted"> {[x.river, x.dates].filter(Boolean).join(' · ')}</span>
            {editable && !x.tripId && <button className="ghost small" onClick={() => set({ trips: (p.trips || []).filter((y) => y !== x) })}>{'✕'}</button>}
          </li>
        ))}
        {!trips.length && <li className="muted">Trips you join in the app are added automatically.</li>}
      </ul>
      {editable && (
        <>
          <h4>Add a past trip</h4>
          <div className="row wrap">
            <input placeholder="Trip (e.g. Dumoine 2024)" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} />
            <input placeholder="River / route" value={t.river} onChange={(e) => setT({ ...t, river: e.target.value })} />
            <input className="short" placeholder="Year or date" value={t.dates} onChange={(e) => setT({ ...t, dates: e.target.value })} />
            <button disabled={!t.name.trim()} onClick={() => { set({ trips: [...(p.trips || []), { ...t, name: t.name.trim() }] }); setT({ name: '', river: '', dates: '' }); }}>Add</button>
          </div>
        </>
      )}
    </section>
  );
}

/** Connect with the person whose profile you're looking at. */
function ConnectButton({ id, name }: { id: string; name: string }) {
  const ps = useTrip(profileStore());
  const mine = myProfileId();
  const me = mine ? ps.get<Profile>('profile', mine) : undefined;
  if (!me || mine === id) return null;
  const on = me.connections?.includes(id);
  const toggle = () => ps.put('profile', mine, { ...me, connections: on ? me.connections!.filter((x) => x !== id) : [...(me.connections || []), id], updated: new Date().toISOString() });
  return <button className={on ? 'small' : 'primary small'} onClick={toggle}>{on ? `✓ Connected with ${name}` : `Connect with ${name}`}</button>;
}

/**
 * My connections in two groups: paddling partners (people you've tripped with, or added as a
 * partner) and friends (everyone else you're connected with). Plan Your Trip's name list shows
 * partners; friends come up as suggestions when you type.
 */
function Connections({ p, set }: { p: Profile; set: (x: Partial<Profile>) => void }) {
  const ps = useTrip(profileStore());
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const mine = myProfileId();
  const tripped = mine ? paddlingPartners(mine) : {};
  const list = (p.connections || []).map((id) => ({ id, c: ps.get<Profile>('profile', id) }));
  const isPartner = (id: string) => !!tripped[id] || !!p.partners?.includes(id);
  const partners = list.filter((x) => isPartner(x.id));
  const friends = list.filter((x) => !isPartner(x.id));
  const add = () => {
    const d = decodeProfile(code);
    if (!d) return setErr('That isn\'t a profile link or code. Ask them to tap "Share profile" and send you the link.');
    if (d.id === myProfileId()) return setErr('That\'s your own profile.');
    const cur = ps.get<Profile>('profile', d.id);
    if (!cur || (d.p.updated || '') > (cur.updated || '')) ps.put('profile', d.id, d.p);
    if (!p.connections?.includes(d.id)) set({ connections: [...(p.connections || []), d.id] });
    setCode(''); setErr('');
  };
  const row = ({ id, c }: { id: string; c?: Profile }, partner: boolean) => (
    <li key={id} className="row spread">
      <button className="linkish row" onClick={() => go(`profile/${id}`)}><Avatar name={c?.name || '?'} photo={c?.photo} size={28} /> <strong>{c?.name || 'Profile not on this device'}</strong> {c && <span className="muted small">{tripped[id] ? `tripped together ${tripped[id]} time${tripped[id] === 1 ? '' : 's'}` : skillSummary(c)}</span>}</button>
      <span className="row">
        {!partner && <button className="small" onClick={() => set({ partners: [...(p.partners || []), id] })}>+ Paddling partner</button>}
        {partner && !tripped[id] && <button className="ghost small" title="Move back to friends" onClick={() => set({ partners: (p.partners || []).filter((x) => x !== id) })}>Move to friends</button>}
        <button className="ghost small" title="Remove connection" onClick={() => set({ connections: p.connections!.filter((x) => x !== id), partners: (p.partners || []).filter((x) => x !== id) })}>✕</button>
      </span>
    </li>
  );
  return (
    <section className="card connections">
      <h3>My connections ({list.length})</h3>
      <p className="muted small">Your contact details are shared only with your connections and the people on your trips.</p>
      <h4>Paddling partners ({partners.length})</h4>
      <p className="muted small">People you've tripped with, or added as a partner. They're listed when you add paddlers to a trip.</p>
      {partners.length > 0 ? <ul className="connlist">{partners.map((x) => row(x, true))}</ul> : <p className="muted small">None yet.</p>}
      <h4>Friends ({friends.length})</h4>
      <p className="muted small">Everyone else you're connected with. They're suggested as you type a paddler's name.</p>
      {friends.length > 0 ? <ul className="connlist">{friends.map((x) => row(x, false))}</ul> : <p className="muted small">None yet.</p>}
      <div className="row">
        <input placeholder="Paste someone's profile link or code to connect" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="primary" onClick={add} disabled={!code.trim()}>Connect</button>
      </div>
      {err && <p className="warn small">{err}</p>}
    </section>
  );
}
