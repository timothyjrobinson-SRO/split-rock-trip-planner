/**
 * Profile overview: the paddler card, one call to action, and every topic as a list row that
 * opens in a dialog. Nothing is edited on the page itself, so it stays short and scannable.
 */
import { useState } from 'react';
import { deviceLink, encodeProfile, missingCore, profileLink, type Profile } from '../lib/profile';
import { SURVEY_QS, surveyProgress } from '../data/paddlerSurvey';
import { ROLES, TRIP_PREFS } from '../data/profile';
import { ProfileCard } from '../components/ProfileCard';
import { CoreProfileSummary } from '../components/ProfileCore';
import { Dialog, LinearProgress, List, ListItem, Menu } from '../components/m3';
import { ConnectButton, TripHistory } from './extras';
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

  if (!editable) return <ReadOnly id={id} p={p} />;

  const firstIncomplete = REQUIRED.findIndex((t) => t.missing!(p).length);
  const groups = (['required', 'gear', 'trips', 'people'] as const).map((g) => ({ g, items: TOPICS.filter((t) => t.group === g) }));

  return (
    <div className="profile-overview">
      <ProfileCard id={id} p={p} />
      <div className="action-row">
        <button type="button" className="tonal" onClick={share}>Share profile</button>
        <Menu label="More profile actions" items={[
          { icon: '🔗', label: 'Copy profile code', onSelect: async () => { await navigator.clipboard?.writeText(encodeProfile(id, p)); flash('Profile code copied'); } },
          { icon: '📱', label: 'Use on another device', onSelect: async () => { await navigator.clipboard?.writeText(deviceLink(id, p)); flash('Private device link copied. Open it on your other phone or computer, and keep it to yourself.'); } },
        ]} />
      </div>

      {left > 0 ? (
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
      ) : null}

      {groups.map(({ g, items }) => (
        <section key={g} className="card list-card">
          <List label={GROUP_LABELS[g]}>
            {items.map((t) => {
              const miss = t.missing?.(p) || [];
              return (
                <ListItem key={t.id} icon={t.icon} headline={t.title} supporting={t.summary(p)}
                  trailing={t.required ? (miss.length ? <span className="tag warn">{miss.length} left</span> : <span className="tag ok">✓</span>) : undefined}
                  onClick={() => setOpen(t)} />
              );
            })}
          </List>
        </section>
      ))}

      <p className="ask-help center">Everything saves as you go. Your answers are copied into each trip you join and kept up to date there.</p>

      {open && (
        <Dialog open onClose={() => setOpen(null)} title={<><span aria-hidden="true">{open.icon}</span> {open.title}</>} supporting={open.intro} wide={open.id === 'survey' || open.id === 'fleet'}>
          <open.Form id={id} p={p} set={set} />
        </Dialog>
      )}
      {toast && <div className="snackbar" role="status">{toast}</div>}
    </div>
  );
}

/** Someone else's profile: what they've chosen to share, read only. */
function ReadOnly({ id, p }: { id: string; p: Profile }) {
  const roles = (p.roles || []).map((r) => ROLES.find((x) => x.id === r)).filter(Boolean);
  const prefs = TRIP_PREFS.filter((t) => p.prefs?.[t.id]);
  return (
    <div className="profile-overview">
      <ProfileCard id={id} p={p} />
      <div className="action-row"><ConnectButton id={id} name={p.name} /></div>
      <p className="ask-help">To add {p.name.split(' ')[0]} to a trip, open the trip's Crew page and choose "Add from profile".</p>
      <CoreProfileSummary p={p} />
      {(roles.length > 0 || prefs.length > 0) && (
        <section className="card list-card">
          <List label="On trips">
            {roles.length > 0 && <ListItem icon="🏕️" headline="Roles" supporting={roles.map((r) => r!.label).join(', ')} />}
            {prefs.map((t) => <ListItem key={t.id} icon="⭐" headline={t.label} supporting={p.prefs![t.id]} />)}
          </List>
        </section>
      )}
      <section className="card"><TripHistory id={id} p={p} editable={false} set={() => {}} /></section>
    </div>
  );
}
