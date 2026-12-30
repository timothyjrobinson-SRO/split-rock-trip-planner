import { Linkify } from '../components/ui';
import { LIB_URL, fmtDay, liveLibLoans } from '../lib/library';
import { QuarterDateTime, timeLabel } from '../components/TimePick';
import { Field, PlaceField, Q, YesNo } from '../components/itin';
import { EditIcon, PersonSelect, dayLabel, money } from '../components/ui';
import { StageChecklist } from '../components/Tasks';
import type { RiverDay } from '../lib/itinerary';
import { useItin } from '../lib/useItin';
import { isFlat, useTripCtx } from '../lib/trip';
import { FloatPlanShare } from '../components/FloatPlan';
import { go } from '../lib/useHash';
import { bookedCosts, computeBalances, type Receipt } from './Costs';
import { useRiverDays } from './Route';
import { Comments } from '../components/Comments';
import { Avatar } from '../components/Avatar';
import { Dialog } from '../components/m3';
import { useEffect, useState } from 'react';

/** Logistics › Safety on the River (moved from the Itinerary in v0.16). */
/**
 * The safety plan (v0.51, on Trip details › Trip info): shows the plan as text. Before there is one, a
 * "Create safety plan" button opens a pop-up with all the questions; after that, a pencil opens it.
 * Launch time is asked only in Trip set-up and shown here.
 */
export function SafetyPage() {
  const { setup, people, meta, route, river, nameOf, tripId } = useItin();
  const { days } = useRiverDays(4);
  const [open, setOpen] = useState(false);
  const flat = isFlat(meta);
  const has = !!(setup.satDevice || setup.homeContact?.trim() || setup.overdue || setup.safetyNotes?.trim() || setup.windRules?.trim() || setup.checkIns?.trim());
  const overdue = setup.overdue ? new Date(setup.overdue).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  const floatPlan = [
    `Float plan: ${meta.name}`,
    `Route: ${route.name} (${river.name})`,
    `Paddlers: ${people.map((p) => p.name).join(', ')}`,
    ...days.map((d) => `${dayLabel(meta.startDate, d.i)}: ${d.layover ? (d.spare ? 'spare day if wind-bound (we may come out a day early)' : 'rest day') : `${d.from?.name || '?'} to ${d.open ? 'no set campsite (as far as we get)' : d.to?.name || '?'}`}`),
    `Satellite messenger: ${setup.satDevice ? nameOf(setup.satDevice) : 'not set'}`,
    ...(setup.checkIns?.trim() ? [`Check-ins: ${setup.checkIns.trim()}`] : []),
    ...(flat && setup.windRules?.trim() ? [`Wind and crossings: ${setup.windRules.trim()}`] : []),
    `If we haven't checked in by ${overdue || '(not set)'}, call ${river.emergencyServices[0]?.name || 'the park'}${river.emergencyServices[0]?.phone ? ` (${river.emergencyServices[0].phone})` : ''} and 911.`,
  ].join('\n');
  return (
    <section className="card safety-card">
      <div className="dc-head">
        <h2>Safety on the {flat ? 'water' : 'river'}</h2>
        <span className="spacer" />
        {has && <button type="button" className="icon-btn edit-ic" aria-label="Edit the safety plan" title="Edit" onClick={() => setOpen(true)}><EditIcon /></button>}
      </div>
      {has ? (
        <dl className="setup-list">
          <div className="setup-row ro"><dt>Launch time on day 1</dt><dd className={setup.launchTime ? '' : 'muted'}>{setup.launchTime ? timeLabel(setup.launchTime) : 'Not set yet (Trip set-up on Pre-trip)'}</dd></div>
          <div className="setup-row ro"><dt>Satellite messenger</dt><dd className={setup.satDevice ? '' : 'muted'}>{setup.satDevice ? `${nameOf(setup.satDevice)} carries it` : 'Not set'}</dd></div>
          <div className="setup-row ro"><dt>Home contact</dt><dd className={setup.homeContact ? '' : 'muted'}>{setup.homeContact || 'Not set'}</dd></div>
          {setup.checkIns?.trim() && <div className="setup-row ro"><dt>Check-ins</dt><dd className="prewrap"><Linkify text={setup.checkIns} /></dd></div>}
          <div className="setup-row ro"><dt>Call for help if no word by</dt><dd className={overdue ? '' : 'muted'}>{overdue || 'Not set'}</dd></div>
          {flat && <div className="setup-row ro"><dt>Wind and lake crossings</dt><dd className={setup.windRules?.trim() ? 'prewrap' : 'muted'}>{setup.windRules?.trim() ? <Linkify text={setup.windRules} /> : 'Not set'}</dd></div>}
          {setup.safetyNotes?.trim() && <div className="setup-row ro"><dt>Other notes</dt><dd className="prewrap"><Linkify text={setup.safetyNotes} /></dd></div>}
        </dl>
      ) : (
        <div className="info-empty">
          <p className="muted">Who carries the satellite messenger, who at home has the float plan, {flat ? 'your rules for wind and big-lake crossings, ' : ''}and when to call for help.</p>
          <button className="filled" onClick={() => setOpen(true)}>Create safety plan</button>
        </div>
      )}
      {has && (
        <div className="safety-foot">
          <FloatPlanShare />
          <a className="button text-btn small" href={`#/trip/${tripId}/book`}>🖨 Trip book</a>
          <button className="text-btn small" onClick={() => navigator.clipboard?.writeText(floatPlan)}>Copy the float plan as text</button>
        </div>
      )}
      <SafetyDialog open={open} onClose={() => setOpen(false)} />
      <Comments thread="safety" label={flat ? 'Safety on the water' : 'Safety on the river'} />
    </section>
  );
}

function SafetyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { setup, setSetup, people, meta } = useItin();
  const flat = isFlat(meta);
  const [d, setD] = useState({ satDevice: '', homeContact: '', overdue: '', safetyNotes: '', windRules: '', checkIns: '' });
  useEffect(() => {
    if (open) setD({ satDevice: setup.satDevice || '', homeContact: setup.homeContact || '', overdue: setup.overdue || '', safetyNotes: setup.safetyNotes || '', windRules: setup.windRules || '', checkIns: setup.checkIns || '' });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => {
    setSetup({ satDevice: d.satDevice || undefined, homeContact: d.homeContact.trim() || undefined, overdue: d.overdue || undefined, safetyNotes: d.safetyNotes.trim() || undefined, windRules: d.windRules.trim() || undefined, checkIns: d.checkIns.trim() || undefined });
    onClose();
  };
  return (
    <Dialog open={open} onClose={onClose} title="Safety plan" actionLabel="Save" action={save} wide>
      <div className="stack-s">
        <label className="field"><span className="field-label">Who carries the satellite messenger (inReach)?</span>
          <PersonSelect value={d.satDevice} people={people} placeholder="Choose" onChange={(satDevice) => setD({ ...d, satDevice })} />
        </label>
        <label className="field"><span className="field-label">Home contact (has the float plan)</span>
          <input value={d.homeContact} placeholder="Name and phone" onChange={(e) => setD({ ...d, homeContact: e.target.value })} />
        </label>
        <label className="field"><span className="field-label">Check-in plan</span>
          <textarea rows={2} value={d.checkIns} placeholder="When and how the group sends word home" onChange={(e) => setD({ ...d, checkIns: e.target.value })} />
        </label>
        <label className="field"><span className="field-label">Call for help if we haven't checked in by</span>
          <QuarterDateTime value={d.overdue} onChange={(overdue) => setD({ ...d, overdue })} />
        </label>
        {flat && (
          <label className="field"><span className="field-label">Wind and lake-crossing rules</span>
            <textarea rows={3} value={d.windRules} placeholder="When do you stay on shore, how do you cross big water, and how do boats stay together?" onChange={(e) => setD({ ...d, windRules: e.target.value })} />
          </label>
        )}
        <label className="field"><span className="field-label">Other notes (optional)</span>
          <textarea rows={3} value={d.safetyNotes} placeholder="e.g. whistle signals, lead and sweep boats, where the first aid kit rides" onChange={(e) => setD({ ...d, safetyNotes: e.target.value })} />
        </label>
        <p className="muted small">Launch time comes from Trip set-up on the Pre-trip page.</p>
      </div>
    </Dialog>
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
 * posted here for the whole crew. Sits at the bottom of Post-trip.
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
        <h2><span className="h-ic" aria-hidden="true">💭</span>Trip debrief</h2>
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

/** Logistics › Post-trip Debrief and Checklist (v0.16): the post-trip questions, gear to return, settling up and the checklist. */
export function DebriefPage() {
  const { store, people, nameOf, tripId, me, meta } = useTripCtx();
  const { setup, setSetup, by } = useItin();
  const loans = store.list<{ gearId: string; personId: string; status: string; lenderId?: string; returned?: boolean }>('gearStatus').filter((s) => s.status === 'borrow' && s.lenderId);
  const gear = store.list<{ name: string }>('gear');
  const libLoans = liveLibLoans(store).filter((l) => l.status !== 'Pending');
  const ids = people.map((p) => p.id);
  const receipts = [...store.list<Receipt>('receipt'), ...bookedCosts(store, ids, (meta as { plannerId?: string }).plannerId)];
  const { transfers } = computeBalances(receipts, store.list<any>('payment'), ids);
  const [editPlan, setEditPlan] = useState(false);
  const answers = store.get<Record<string, string>>('debrief', me || 'anon') || {};
  const all = people.map((p) => ({ p, a: store.get<Record<string, string>>('debrief', p.id) || {} })).filter((x) => Object.values(x.a).some(Boolean));
  return (
    <div className="stack">
      <section className="card">
        <h2><span className="h-ic" aria-hidden="true">🧽</span>Gear clean-up and return</h2>
        {/* v0.98: no yes/no question; the plan, or a note that there isn't one yet. */}
        {setup.gearPlanText?.trim() || editPlan ? (
          <Field value={setup.gearPlanText} placeholder="e.g. Dry tents at Jacob's on Monday, barrels back to Bill" onSave={(gearPlanText) => { setSetup({ gearPlanText, gearPlan: gearPlanText.trim() ? 'yes' : undefined }); setEditPlan(false); }} />
        ) : (
          <>
            <p className="muted">No clean-up and return plan added yet.</p>
            <div className="row card-actions"><button className="tonal small" onClick={() => setEditPlan(true)}>+ Add the plan</button></div>
          </>
        )}
        <details className="advice">
          <summary>Things to think about</summary>
          <ul className="info">{POST_TRIP_ADVICE.map((a) => <li key={a.title}><strong>{a.title}</strong><div className="small">{a.body}</div></li>)}</ul>
        </details>
        <Comments thread="post:gearCleanup" label="Gear clean-up and return" />
      </section>

      <StageChecklist stage="post" title="Post-trip to do list" />

      <section className="card">
        <h2><span className="h-ic" aria-hidden="true">📦</span>Gear to return</h2>
        {loans.length || libLoans.length ? (
          <ul className="checklist">
            {/* v0.184: SRO Gear Lending Library loans: returned when the owner checks them in, in the library. */}
            {libLoans.map((l) => (
              <li key={l.id} className={l.status === 'Returned' ? 'done' : ''}>
                <span className="check"><span className={'lib-tick' + (l.status === 'Returned' ? ' on' : '')} aria-hidden="true">{l.status === 'Returned' ? '✓' : ''}</span> {nameOf(l.personId)} returns {l.qty > 1 ? `${l.qty} × ` : ''}{l.item} to {l.owner || 'its owner'} by {fmtDay(l.end)} <span className="tag lib-tag">SRO library</span>{l.status === 'Return pending' && <span className="muted small"> · being checked in</span>}</span>
              </li>
            ))}
            {loans.map((l) => (
              <li key={l.id} className={l.returned ? 'done' : ''}>
                <label className="check"><input type="checkbox" checked={!!l.returned} onChange={(e) => store.patch('gearStatus', l.id, { returned: e.target.checked })} /> {nameOf(l.personId)} returns {gear.find((g) => g.id === l.gearId)?.name || 'gear'} to {nameOf(l.lenderId)}</label>
              </li>
            ))}
          </ul>
        ) : <p className="muted small">No borrowed gear recorded.</p>}
        {libLoans.some((l) => l.status !== 'Returned') && <p className="muted small">Library gear is ticked off once its owner checks it back in, in the <a href={LIB_URL} target="_blank" rel="noreferrer">SRO Gear Lending Library</a>.</p>}
        <Comments thread="post:gearReturn" label="Gear to return" />
      </section>

    </div>
  );
}

export type { RiverDay };
