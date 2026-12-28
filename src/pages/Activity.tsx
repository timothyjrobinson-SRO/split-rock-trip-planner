import { useMemo } from 'react';
import { Avatar } from '../components/Avatar';
import { authOn } from '../lib/auth';
import { useCrewList } from '../lib/membership';
import { useTrip } from '../lib/store';
import { useTripCtx, type Person } from '../lib/trip';
import { go } from '../lib/useHash';
import { ago } from '../lib/live';
import { useIsLeader } from './Dashboard';

/**
 * Crew activity (v0.124): a simple page for trip leaders. For each paddler, when they were last
 * active in the app (from their Google sign-in, when sign-in is on) and the changes they've made to
 * this trip: the last one, how many this week and how many in all.
 */

// What a change was to, in plain words, by the kind of record it changed.
const WHAT: Record<string, string> = {
  person: 'the roster', meta: 'the trip details', info: 'Route info', itin: 'the plan', setup: 'the trip set-up', task: 'the to do list', taskDone: 'the to do list', myTask: 'their own to do list',
  meal: 'the menu', pantry: 'the food lists', recipe: 'a recipe', gear: 'the gear lists', gearStatus: 'their gear', boat: 'the boats', tent: 'the tents', reservation: 'reservations',
  receipt: 'costs', comment: 'a comment', topic: 'a discussion', topicPost: 'a discussion', post: 'an announcement', customDecision: 'a decision', poll: 'a poll', vote: 'a vote',
  rapid: 'the map', campsite: 'the map', poi: 'the map', mapnote: 'the map', hiddenPin: 'the map', travel: 'their travel answers', post_trip: 'post-trip', skill: 'the skills review',
};
const IGNORE = new Set(['flowDay', 'seen', 'read']);

export default function ActivityPage() {
  const { store, people, tripId } = useTripCtx();
  useTrip(store);
  const leader = useIsLeader();
  const { members } = useCrewList(tripId, authOn && leader);
  const week = Date.now() - 7 * 86400000;
  const rows = useMemo(() => {
    const recs = store.recent(1_000_000).filter((r) => r.updated_by && !IGNORE.has(r.kind));
    return (people as (Person & { profileId?: string; placeholder?: boolean; photo?: string })[]).filter((p) => !p.placeholder).map((p) => {
      const mine = recs.filter((r) => r.updated_by === p.id);
      const m = members?.find((x) => (p.profileId && x.profileId === p.profileId) || x.name === p.name);
      return { p, m, last: mine[0], n: mine.length, week: mine.filter((r) => new Date(r.updated_at).getTime() > week).length };
    }).sort((a, b) => (b.m?.lastSeen || b.last?.updated_at || '').localeCompare(a.m?.lastSeen || a.last?.updated_at || ''));
  }, [store, people, members, week]);
  if (!leader) return <section className="card"><h2>Crew activity</h2><p className="muted">Only trip leaders can see this page.</p></section>;
  const when = (iso?: string) => (iso ? <span title={new Date(iso).toLocaleString()}>{ago(iso)}</span> : <span className="muted">Never</span>);
  return (
    <div className="stack">
      <section className="card activity">
        <div className="row spread wrap">
          <h2><span className="h-ic" aria-hidden="true">📊</span>Crew activity</h2>
          <button className="text-btn small" onClick={() => go(`trip/${tripId}/roster`)}>‹ Back to the roster</button>
        </div>
        <p className="muted small">When each paddler last used the app and what they've changed on this trip. Only leaders see this page.</p>
        <div className="tblwrap">
          <table className="tbl act-tbl">
            <thead><tr><th>Paddler</th><th>Last active</th><th>Last change</th><th className="num">This week</th><th className="num">All changes</th></tr></thead>
            <tbody>
              {rows.map(({ p, m, last, n, week }) => (
                <tr key={p.id}>
                  <td><span className="act-who"><Avatar name={p.name} photo={p.photo} size={28} />{p.name}</span></td>
                  <td>{authOn ? (m ? when(m.lastSeen) : <span className="muted">Not signed in to this trip</span>) : <span className="muted">Needs sign-in</span>}</td>
                  <td>{last ? <>{when(last.updated_at)}<span className="act-what muted small">{WHAT[last.kind] ? `Changed ${WHAT[last.kind]}` : 'Changed the trip'}</span></> : <span className="muted">No changes yet</span>}</td>
                  <td className="num">{week || '—'}</td>
                  <td className="num">{n || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!authOn && <p className="muted small">Last active needs Google sign-in, which isn't on for this trip. Changes still show.</p>}
      </section>
    </div>
  );
}
