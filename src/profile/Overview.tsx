/**
 * Profile overview: the paddler card, one call to action, and every topic as a list row that
 * opens in a dialog. Nothing is edited on the page itself, so it stays short and scannable.
 */
import { Fragment, useState } from 'react';
import { deviceLink, encodeProfile, missingCore, profileLink, skillSummary, trainingList, type Profile } from '../lib/profile';
import { MY_GEAR } from '../data/myGear';
import { Avatar } from '../components/Avatar';
import { boatTitle } from '../components/Fleet';
import { EditIcon } from '../components/ui';
import { SURVEY_QS, surveyProgress } from '../data/paddlerSurvey';
import { ROLES, TRIP_PREFS } from '../data/profile';
import { ProfileCard } from '../components/ProfileCard';
import { CoreProfileSummary } from '../components/ProfileCore';
import { Dialog, LinearProgress, Menu } from '../components/m3';
import { ConnectButton } from './extras';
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

      <div className="prof-stats" role="list">
        <Stat n={(p.trips || []).length} label="Trips" />
        <Stat n={(p.fleet || []).length} label="Boats" />
        <Stat n={certs} label="Certificates" />
        <Stat n={(p.connections || []).length} label="Connections" />
      </div>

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
          <h2 className="overline">{GROUP_LABELS[g]}</h2>
          <div className="prof-grid">
            {items.map((t) => {
              const miss = editable ? t.missing?.(p) || [] : [];
              return (
                <article key={t.id} className={'card prof-sec' + (t.id === 'history' ? ' wide' : '')}>
                  <div className="ps-head">
                    <h3><span className="ps-ic" aria-hidden="true">{t.icon}</span>{t.title}</h3>
                    {miss.length > 0 && <span className="tag warn">{miss.length} left</span>}
                    {editable && <button className="icon-btn edit-ic" aria-label={`Edit ${t.title}`} title="Edit" onClick={() => setOpen(t)}><EditIcon /></button>}
                  </div>
                  <TopicBody t={t} id={id} p={p} owner={editable} />
                </article>
              );
            })}
          </div>
        </section>
      ))}

      {editable && <p className="ask-help center">Your answers are copied into each trip you join and kept up to date there.</p>}

      {open && (
        <Dialog open onClose={() => setOpen(null)} title={open.title} supporting={open.intro} wide={open.id === 'survey' || open.id === 'fleet'}>
          <open.Form id={id} p={p} set={set} />
        </Dialog>
      )}
      <Dialog open={card} onClose={() => setCard(false)} title="Paddler card"><ProfileCard id={id} p={p} /></Dialog>
      {toast && <div className="snackbar" role="status">{toast}</div>}
    </div>
  );
}

/** Topics anyone can see on someone else's profile. Contact, health and settings stay private. */
const PUBLIC_TOPICS = ['paddling', 'training', 'mygear', 'fleet', 'roles', 'prefs', 'history'];

function Stat({ n, label }: { n: number; label: string }) {
  return <div className="ps-stat" role="listitem"><strong>{n}</strong><span>{label}</span></div>;
}

/** What a topic says, laid out for reading. */
function TopicBody({ t, id, p, owner }: { t: Topic; id: string; p: Profile; owner: boolean }) {
  const empty = <p className="muted">{owner ? 'Not filled in yet.' : 'Not shared.'}</p>;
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
      if (!tr.length) return p.swim ? <p className="muted">No certificates added.</p> : empty;
      return <div className="chips">{tr.flatMap((g) => g.items).map((i) => <span key={i.label} className={'chip static' + (i.expired ? ' expired' : '')}>{i.label}{i.expired ? ' (expired)' : ''}</span>)}</div>;
    }
    case 'health':
      return <p><span className="tag">Private</span> <span className="small muted">{t.summary(p)}</span></p>;
    case 'mygear': {
      const yes = MY_GEAR.filter((g) => p.myGear?.[g.id] === 'yes');
      return yes.length ? <div className="chips">{yes.map((g) => <span key={g.id} className="chip static">{g.id === 'pfd' && p.rescuePfd === 'yes' ? 'Rescue PFD' : g.label.replace(/ \(.*\)/, '')}</span>)}</div> : empty;
    }
    case 'fleet':
      return p.fleet?.length ? <ul className="ps-list">{p.fleet.map((b, i) => <li key={i}>{boatTitle(p.name, b)}</li>)}</ul> : empty;
    case 'roles': {
      const roles = (p.roles || []).map((r) => ROLES.find((x) => x.id === r)?.label || r);
      return roles.length ? <div className="chips">{roles.map((r) => <span key={r} className="chip static">{r}</span>)}</div> : empty;
    }
    case 'prefs': {
      const prefs = TRIP_PREFS.filter((x) => p.prefs?.[x.id]);
      return prefs.length ? <dl className="ps-dl">{prefs.map((x) => <Fragment key={x.id}><dt>{x.label}</dt><dd>{p.prefs![x.id]}</dd></Fragment>)}</dl> : empty;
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

