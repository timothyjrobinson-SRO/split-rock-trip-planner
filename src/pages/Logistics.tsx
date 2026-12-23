import { timeLabel } from '../components/TimePick';
import { Field, PlaceField, Q, YesNo } from '../components/itin';
import { PersonSelect, dayLabel, money } from '../components/ui';
import { StageChecklist } from '../components/Tasks';
import type { RiverDay } from '../lib/itinerary';
import { useItin } from '../lib/useItin';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { bookedCosts, computeBalances, type Receipt } from './Costs';
import { useRiverDays } from './Route';
import { Comments } from '../components/Comments';
import { Avatar } from '../components/Avatar';
import { Dialog } from '../components/m3';
import { useState } from 'react';

/** Logistics › Safety on the River (moved from the Itinerary in v0.16). */
export function SafetyPage() {
  const { setup, setSetup, by, people, meta, route, river, nameOf } = useItin();
  const { days } = useRiverDays(4);
  const floatPlan = [
    `Float plan: ${meta.name}`,
    `Route: ${route.name} (${river.name})`,
    `Paddlers: ${people.map((p) => p.name).join(', ')}`,
    ...days.map((d) => `${dayLabel(meta.startDate, d.i)}: ${d.layover ? 'rest day' : `${d.from?.name || '?'} to ${d.open ? 'no set campsite (as far as we get)' : d.to?.name || '?'}`}`),
    `Satellite messenger: ${setup.satDevice ? nameOf(setup.satDevice) : 'not set'}`,
    `If we haven't checked in by ${setup.overdue || '(not set)'}, call ${river.emergencyServices[0]?.name || 'the park'}${river.emergencyServices[0]?.phone ? ` (${river.emergencyServices[0].phone})` : ''} and 911.`,
  ].join('\n');
  return (
    <div className="stack">
      <section className="card">
        <h2>Safety on the River</h2>
        <p className="small safety-launch"><strong>Launch time on day 1:</strong> {setup.launchTime ? timeLabel(setup.launchTime) : <span className="muted">not set yet</span>} <span className="muted">(set in Trip set-up on the Pre-Trip page)</span></p>
        <Q pq label="Who carries the satellite messenger (inReach)?" by={by('satDevice')}><PersonSelect value={setup.satDevice} people={people} placeholder="Choose" onChange={(satDevice) => setSetup({ satDevice })} /></Q>
        <Q pq label="Home contact (has the float plan)" by={by('homeContact')}><Field value={setup.homeContact} placeholder="Name and phone" onSave={(homeContact) => setSetup({ homeContact })} /></Q>
        <Q pq label="Call for help if we haven't checked in by" by={by('overdue')}><Field type="datetime-local" value={setup.overdue} onSave={(overdue) => setSetup({ overdue })} /></Q>
        <div className="safety-foot">
          <button className="tonal small" onClick={() => navigator.clipboard?.writeText(floatPlan)}>Copy float plan for the home contact</button>
          <p className="muted small">Emergency numbers and the trip's emergency plan are on the Trip info page, under Emergency details.</p>
        </div>
        <Comments thread="safety" label="Safety on the river" />
      </section>
      <StageChecklist stage="river" />
    </div>
  );
}

/** Placeholder: Split Rock advice for after the trip. To be replaced with the real content. */
const POST_TRIP_ADVICE = [
  { title: 'Dry everything within 24 hours', body: 'Tents, tarps, sleeping bags and dry bags. Pitch tents in the yard or hang them in a garage. Mildew sets in fast.' },
  { title: 'Clean and inspect boats and paddles', body: 'Rinse off sand and grit, look for new gouges or cracked gunwales, check outfitting and float bags.' },
  { title: 'Return borrowed and rented gear', body: 'Clean it first. Check the Gear tab for who lent what.' },
  { title: 'Restock the kits', body: 'First aid kit, repair kit, fuel, and kitchen staples. Note what ran out.' },
  { title: 'Wash the barrels and food bags', body: 'Mild soap and a good airing so they don’t smell next trip.' },
];
const DEBRIEF_QS = ['What went well?', 'What would you change next time?', 'Notes for the next trip on this river (water level, campsites, portages)'];

/**
 * Trip debrief (v0.40): each paddler adds their reflections in a pop-up, and everyone's are
 * posted here for the whole crew. Sits at the bottom of Post-Trip.
 */
export function TripDebrief() {
  const { store, people, me } = useTripCtx();
  const [open, setOpen] = useState(false);
  const mine = store.get<Record<string, string>>('debrief', me || 'anon') || {};
  const [draft, setDraft] = useState<Record<string, string>>({});
  const all = people.map((p) => ({ p: p as { id: string; name: string; photo?: string }, a: store.get<Record<string, string>>('debrief', p.id) || {} })).filter((x) => DEBRIEF_QS.some((q) => x.a[q]));
  const has = DEBRIEF_QS.some((q) => mine[q]);
  const start = () => { setDraft({ ...mine }); setOpen(true); };
  const save = () => { if (me) store.put('debrief', me, { ...mine, ...draft, at: new Date().toISOString() }); setOpen(false); };
  return (
    <section className="card debrief-card" id="debrief">
      <div className="row spread wrap">
        <h2>Trip debrief</h2>
        {me ? <button className={has ? 'tonal' : 'filled'} onClick={start}>{has ? 'Edit my reflections' : 'Add my reflections'}</button> : <span className="muted small">Pick your name under "I am…" at the top to add yours.</span>}
      </div>
      <p className="muted small">Everyone's reflections on the trip, shared with the whole crew.</p>
      {!all.length && <p className="muted">No reflections yet.</p>}
      <div className="debrief-list">
        {all.map(({ p, a }) => (
          <article key={p.id} className="debrief-entry">
            <header><Avatar name={p.name} photo={p.photo} size={36} /><strong>{p.name}</strong>{p.id === me && <span className="tag ok">You</span>}</header>
            <dl>{DEBRIEF_QS.filter((q) => a[q]).map((q) => <div key={q}><dt>{q}</dt><dd>{a[q]}</dd></div>)}</dl>
          </article>
        ))}
      </div>
      <Comments thread="debrief" label="Trip debrief" />
      <Dialog open={open} onClose={() => setOpen(false)} title="My reflections" supporting="Shared with everyone on the trip." actionLabel="Post" action={save} wide>
        <div className="mealform">
          {DEBRIEF_QS.map((q) => (
            <label key={q} className="field"><span className="field-label">{q}</span>
              <textarea rows={3} value={draft[q] || ''} onChange={(e) => setDraft((d) => ({ ...d, [q]: e.target.value }))} />
            </label>
          ))}
        </div>
      </Dialog>
    </section>
  );
}

/** Logistics › Post-Trip Debrief and Checklist (v0.16): the post-trip questions, gear to return, settling up and the checklist. */
export function DebriefPage() {
  const { store, people, nameOf, tripId, me, meta } = useTripCtx();
  const { setup, setSetup, by } = useItin();
  const loans = store.list<{ gearId: string; personId: string; status: string; lenderId?: string; returned?: boolean }>('gearStatus').filter((s) => s.status === 'borrow' && s.lenderId);
  const gear = store.list<{ name: string }>('gear');
  const ids = people.map((p) => p.id);
  const receipts = [...store.list<Receipt>('receipt'), ...bookedCosts(store, ids, (meta as { plannerId?: string }).plannerId)];
  const { transfers } = computeBalances(receipts, store.list<any>('payment'), ids);
  const answers = store.get<Record<string, string>>('debrief', me || 'anon') || {};
  const all = people.map((p) => ({ p, a: store.get<Record<string, string>>('debrief', p.id) || {} })).filter((x) => Object.values(x.a).some(Boolean));
  return (
    <div className="stack">
      <section className="card">
        <h2>Gear clean-up and return</h2>
        <Q label="Do you have a post-trip plan for gear clean-up and return?" by={by('gearPlan')}><YesNo value={setup.gearPlan} onChange={(gearPlan) => setSetup({ gearPlan })} /></Q>
        {setup.gearPlan === 'yes' && <div className="indent"><Q label="The plan"><Field value={setup.gearPlanText} placeholder="e.g. dry tents at Jacob's Monday, barrels back to Bill" onSave={(gearPlanText) => setSetup({ gearPlanText })} /></Q></div>}
        {setup.gearPlan === 'no' && (
          <div className="indent">
            <p className="muted small">Things to address post-trip (placeholder advice, to be replaced with Split Rock's own guidance):</p>
            <ul className="info">{POST_TRIP_ADVICE.map((a) => <li key={a.title}><strong>{a.title}</strong><div className="small">{a.body}</div></li>)}</ul>
          </div>
        )}
      </section>

      <StageChecklist stage="post" title="Post-trip checklist" />

      <section className="card">
        <h3>🎒 Gear to return</h3>
        {loans.length ? (
          <ul className="checklist">
            {loans.map((l) => (
              <li key={l.id} className={l.returned ? 'done' : ''}>
                <label className="check"><input type="checkbox" checked={!!l.returned} onChange={(e) => store.patch('gearStatus', l.id, { returned: e.target.checked })} /> {nameOf(l.personId)} returns {gear.find((g) => g.id === l.gearId)?.name || 'gear'} to {nameOf(l.lenderId)}</label>
              </li>
            ))}
          </ul>
        ) : <p className="muted small">No borrowed gear recorded.</p>}
        <h3>💵 Settle up</h3>
        {!store.get<{ open?: boolean }>('itin', 'costSplit')?.open ? <p className="muted small">The split opens on Costs once all the costs are in.</p> : transfers.length ? <ul className="info">{transfers.map((t) => <li key={t.from + t.to}>{nameOf(t.from)} pays {nameOf(t.to)} <strong>{money(t.amount)}</strong></li>)}</ul> : <p className="muted small">All square so far.</p>}
        <button className="linkish small" onClick={() => go(`trip/${tripId}/costs`)}>Open Costs</button>
      </section>
    </div>
  );
}

export type { RiverDay };
