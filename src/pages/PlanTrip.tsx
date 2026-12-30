import { QuarterDateTime } from '../components/TimePick';
import { DriveButton } from '../components/DrivePick';
import { cropImage } from '../components/Cropper';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Choice, Q, YesNo } from '../components/itin';
import { Avatar } from '../components/Avatar';
import { riverById, riversFor, type AccessOption, type River } from '../data/rivers';
import { accessLine } from '../lib/access';
import { tripCalendar, calendarRange } from '../lib/calendar';
import { createPlannedTrip, defaultTripName, inviteMailto, paddlingPartners, tripLink, type CrewRow, type DateRange, type Invite, type PlanAnswers, type PlanTent, type Rental, type Reservation, type Attachment, resvConflicts, RESV_KINDS } from '../lib/newTrip';
import { myProfileId, profileStore, skillSummary, type Child, type Dog, type Profile } from '../lib/profile';
import { FamilyEditor } from '../components/Family';
import { getStore, uid, useTrip } from '../lib/store';
import { boatTitle, okForTrip } from '../components/Fleet';
import { go } from '../lib/useHash';
import { VERSION_LABEL } from '../version';
import { routeStats } from '../lib/obstacles';

const DRAFT_KEY = 'srtp:planDraft';
const blank = (): PlanAnswers => ({ crew: [{ mode: 'me' }] });
const TRIP_TYPES = ['Base Camping', 'Expedition'];

/**
 * "Plan Your Trip": questions in three sections (Trip details, Trip Participants, Trip Logistics) that
 * set up a new overnight trip. Each answer opens the next question; the answers build the draft plan.
 * The planner can answer for everyone now; anything left open goes to Trip decisions on My details.
 */
const onThe = (n?: string) => (!n ? '' : /^the /i.test(n) ? `in ${n}` : /river|canyon|gorge/i.test(n) ? `on the ${n}` : `at ${n}`);

export default function PlanTrip() {
  const ps = useTrip(profileStore());
  const [a, setA] = useState<PlanAnswers>(() => { try { const d = { ...blank(), ...JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}') }; if (d.tripType === 'Day Trip') d.tripType = undefined; return d; } catch { return blank(); } });
  const [done, setDone] = useState<ReturnType<typeof createPlannedTrip> | null>(null);
  useEffect(() => { if (!done) try { localStorage.setItem(DRAFT_KEY, JSON.stringify(a)); } catch { /* storage unavailable */ } }, [a, done]);
  const [savedAt, setSavedAt] = useState<string>('');
  const saveForLater = () => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(a)); } catch { /* storage unavailable */ } setSavedAt(new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })); };
  const set = (p: Partial<PlanAnswers>) => setA((x) => ({ ...x, ...p }));
  const resvList = a.resvList || (a.resv && Object.keys(a.resv).length ? [{ id: 'r1', ...a.resv }] : []);

  const myId = myProfileId();
  const me = myId ? ps.get<Profile>('profile', myId) : undefined;
  const partners = useMemo(() => (myId ? paddlingPartners(myId) : {}), [myId]);
  const connections = (me?.connections || []).map((id) => ({ id, p: ps.get<Profile>('profile', id) })).filter((c) => c.p) as { id: string; p: Profile }[];
  connections.sort((x, y) => (partners[y.id] || 0) - (partners[x.id] || 0) || x.p.name.localeCompare(y.p.name));

  const custom = a.riverId === 'custom';
  const river = a.riverId && !custom ? riverById(a.riverId) : undefined;
  const days = (a.nights || 0) + 1;
  // Which questions are open: each one appears once the one before it is answered.
  const q1 = !!a.name?.trim();
  const q2 = q1 && (a.paddling === 'Whitewater' || a.paddling === 'Flat Water');
  const choices = riversFor(a.paddling === 'Flat Water' ? 'flatwater' : 'whitewater').sort((x, y) => x.name.localeCompare(y.name));
  const q3 = q2 && !!a.tripType;
  const q4 = q3 && !!a.nights;
  const q4done = q4 && (a.hasDate === 'yes' ? !!a.date : a.hasDate === 'no');
  const q5 = q4done;
  const q5done = q5 && (custom ? !!a.customRiver?.trim() && !!a.customPutIn?.trim() : !!a.riverId && !!a.putInId && !!a.takeOutId);
  const q6 = q5done;
  const detailsDone = q6 && (a.travel === 'no' || (a.travel === 'yes' && a.travelBefore != null && a.travelAfter != null));
  const named = (r: CrewRow) => r.mode === 'me' || (r.mode === 'connection' && !!r.profileId) || !!r.name?.trim();
  const q8 = detailsDone && a.crew.length > 0;
  const q9 = q8 && !!a.children;
  const baseCamp = a.tripType === 'Base Camping';
  const q10 = q9 && !!a.dogs && baseCamp;
  const partsDone = q9 && !!a.dogs && (!baseCamp || !!a.diffTravel);
  const rentDone = a.rentCanoes === 'no' || a.rentCanoes === 'unknown' || (a.rentCanoes === 'yes' && !!a.rentBooked);
  const logisticsDone = partsDone && !!a.reservation && rentDone && !!a.tents && (a.tripType !== 'Expedition' || a.restDay === 'no' || (a.restDay === 'yes' && a.restDayIdx != null));

  const cal = tripCalendar({ startDate: a.hasDate === 'yes' ? a.date || '' : '', days, travelBefore: a.travel === 'yes' ? a.travelBefore : 0, travelAfter: a.travel === 'yes' ? a.travelAfter : 0, tripType: a.tripType });

  const addRow = () => set({ crew: [...a.crew, { mode: 'person' } as CrewRow].slice(0, 40) });
  const removeRow = (i: number) => set({ crew: a.crew.filter((_, j) => j !== i) });
  const setRow = (i: number, r: Partial<CrewRow>) => set({ crew: a.crew.map((x, j) => (j === i ? { ...x, ...r } : x)) });
  const rowName = (r: CrewRow, i: number) => (r.mode === 'me' ? me?.name || r.name || 'You' : r.mode === 'connection' && r.profileId ? ps.get<Profile>('profile', r.profileId)?.name || '' : r.name?.trim()) || `Paddler ${i + 1}`;
  const rowProfile = (r: CrewRow) => (r.mode === 'me' ? me : r.mode === 'connection' && r.profileId ? ps.get<Profile>('profile', r.profileId) : undefined);

  /** "Add this child (or dog) to their profile?" Yes: saved on the responsible person's profile for next time. */
  const addToProfile = (r: CrewRow, key: 'kids' | 'dogs', x: Child | Dog) => {
    const pid = r.mode === 'me' ? myId : r.profileId;
    const p = pid ? ps.get<Profile>('profile', pid) : undefined;
    if (!pid || !p) return;
    const l = ((p[key] || []) as (Child | Dog)[]).filter((y) => y.id !== x.id);
    ps.put('profile', pid, { ...p, [key]: [...l, x], updated: new Date().toISOString() });
  };

  const create = () => {
    const res = createPlannedTrip({ ...a, headcount: a.crew.length, kidList: [], dogList: [] });
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* */ }
    setDone(res);
  };

  if (done) return <Created {...done} plannerName={me?.name} />;
  let n = 0;
  const num = () => `${++n}. `;

  return (
    <div className="home plantrip">
      <header className="pt-bar">
        <button className="text-btn" onClick={() => go('')}>← All trips</button>
        <span className="spacer" />
        <button className="text-btn" onClick={() => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* */ } setA(blank()); setSavedAt(''); }}>Start over</button>
        <button className="tonal" onClick={saveForLater}>Save and finish later</button>
      </header>
      {savedAt && <div className="banner ok">Saved at {savedAt}. Your answers stay on this device, and "Continue planning" on the home page brings you back here. Once everything is filled in, press Create trip plan at the bottom.</div>}
      <section className="pt-hero">
        <p className="pt-kicker">New trip</p>
        <h1>Plan your trip</h1>
        <p className="pt-sub">Answer a few questions and the planner builds your trip: the calendar, crew, boats, menu, gear and timeline. Everything can be changed later.</p>
        <ol className="pt-steps" aria-label="Sections">
          <li className={detailsDone ? 'done' : 'on'}><span>{detailsDone ? '✓' : 1}</span>Trip details</li>
          <li className={partsDone ? 'done' : detailsDone ? 'on' : ''}><span>{partsDone ? '✓' : 2}</span>Paddlers</li>
          <li className={logisticsDone ? 'done' : partsDone ? 'on' : ''}><span>{logisticsDone ? '✓' : 3}</span>Logistics</li>
        </ol>
        {!me && <p className="warn small">You don't have a profile on this device yet. You can still plan, but <button className="linkish" onClick={() => go('profile')}>create your profile</button> to bring in your connections and join the trip as yourself.</p>}
      </section>

      <h2 className="sechead">Trip details</h2>
      <section className="card">
        <Q label={num() + 'What do you want to call this trip?'} hint="This name is used everywhere for this trip.">
          <input aria-label="Trip name" placeholder="e.g. Petawawa long weekend 2027" value={a.name || ''} onChange={(e) => set({ name: e.target.value })} />
        </Q>
        {q1 && <Q label={num() + 'Is this a flatwater or a whitewater canoe trip?'} hint="Flatwater trips leave the whitewater gear and the whitewater skills review off the lists.">
          <Choice value={a.paddling} options={['Flat Water', 'Whitewater']} onChange={(v) => set({ paddling: (v || undefined) as PlanAnswers['paddling'] })} />
        </Q>}

        {q2 && (
          <Q label={num() + 'What kind of trip are you planning?'}>
            <Choice value={a.tripType} options={TRIP_TYPES} onChange={(v) => set({ tripType: (v || undefined) as PlanAnswers['tripType'] })} />
          </Q>
        )}

        {q3 && (
          <Q label={num() + 'How many nights will you be on the water?'} hint="This sets up the trip calendar.">
            <input type="number" className="tiny" min={1} max={30} aria-label="Nights on the water" value={a.nights ?? ''} onChange={(e) => set({ nights: e.target.value ? Math.max(1, Math.min(30, +e.target.value)) : undefined })} />
            {a.nights ? <span className="muted small"> {a.nights} night{a.nights === 1 ? '' : 's'}, {a.nights + 1} days on the water</span> : null}
          </Q>
        )}
        {q4 && (
          <Q label={num() + 'Do you have dates in mind?'}>
            <YesNo value={a.hasDate} onChange={(hasDate) => set({ hasDate })} />
            {a.hasDate === 'yes' && (
              <div className="indent">
                <label className="small">First day on the water <input type="date" aria-label="First day on the water" value={a.date || ''} onChange={(e) => set({ date: e.target.value })} /></label>
                {a.date && <p className="muted small">On the water {calendarRange(cal.filter((d) => d.kind === 'river'))}.</p>}
              </div>
            )}
            {a.hasDate === 'no' && (
              <div className="indent">
                <p className="small">Suggest some dates by picking first day and last day of the trip. The group you invite will be able to vote on which works best for them.</p>
                <DateRangePicker ranges={a.dateRanges || []} onChange={(dateRanges) => set({ dateRanges })} length={days + (a.travel === 'yes' ? (a.travelBefore || 0) + (a.travelAfter || 0) : 0)} />
              </div>
            )}
          </Q>
        )}

        {q5 && (
          <Q label={num() + 'Where are you planning to go?'} hint="More rivers, lakes and parks are coming, and you'll be able to add your own.">
            <select aria-label="Destination" value={a.riverId || ''} onChange={(e) => { const r = choices.find((x) => x.id === e.target.value); set({ riverId: e.target.value || undefined, putInId: r?.accessOptions.putIns.find((o) => o.typical)?.id, takeOutId: r?.accessOptions.takeOuts.find((o) => o.typical)?.id }); }}>
              <option value="">Choose a destination…</option>
              {choices.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.region})</option>)}
              <option value="custom">Somewhere else (type it in)</option>
            </select>
            {custom && (
              <div className="indent pt-custom">
                <label className="field"><span className="field-label">Destination</span><input value={a.customRiver || ''} placeholder="e.g. Dumoine River, Kipawa Lake" onChange={(e) => set({ customRiver: e.target.value })} /></label>
                <div className="grid2">
                  <label className="field"><span className="field-label">Put-in</span><input value={a.customPutIn || ''} placeholder="Where you start" onChange={(e) => set({ customPutIn: e.target.value })} /></label>
                  <label className="field"><span className="field-label">Take-out (if different)</span><input value={a.customTakeOut || ''} placeholder="Where you finish" onChange={(e) => set({ customTakeOut: e.target.value })} /></label>
                </div>
                <p className="muted small">River guide details (rapids, campsites, water levels) aren't available for places typed in by hand. You can add your own notes in Route info.</p>
              </div>
            )}
            {river && (
              <div className="indent access">
                <AccessPick label="Where do you want to put in?" options={river.accessOptions.putIns} value={a.putInId} onChange={(putInId) => set({ putInId })} river={river} kind="put-in" other={river.accessOptions.takeOuts.find((x) => x.id === a.takeOutId)} />
                <AccessPick label="Where do you want to take out?" options={river.accessOptions.takeOuts} value={a.takeOutId} onChange={(takeOutId) => set({ takeOutId })} river={river} kind="take-out" other={river.accessOptions.putIns.find((x) => x.id === a.putInId)} />
                {a.putInId && a.takeOutId && <RouteStats riverId={river.id} putInId={a.putInId} takeOutId={a.takeOutId} />}
              </div>
            )}
          </Q>
        )}

        {q6 && (
          <Q label={num() + 'Do you need to add travel days to your itinerary?'}>
            <YesNo value={a.travel} onChange={(travel) => set({ travel, travelBefore: travel === 'yes' ? a.travelBefore ?? 1 : undefined, travelAfter: travel === 'yes' ? a.travelAfter ?? 1 : undefined })} />
            {a.travel === 'yes' && (
              <div className="indent row wrap">
                <label className="small">Days at the start <input type="number" className="tiny" min={0} max={7} aria-label="Travel days at the start" value={a.travelBefore ?? ''} onChange={(e) => set({ travelBefore: e.target.value === '' ? undefined : Math.max(0, Math.min(7, +e.target.value)) })} /></label>
                <label className="small">Days at the end <input type="number" className="tiny" min={0} max={7} aria-label="Travel days at the end" value={a.travelAfter ?? ''} onChange={(e) => set({ travelAfter: e.target.value === '' ? undefined : Math.max(0, Math.min(7, +e.target.value)) })} /></label>
              </div>
            )}
            {detailsDone && a.hasDate === 'no' && !!a.dateRanges?.length && <p className="muted small">Dates to vote on: {a.dateRanges.map(fmtRange).join('; ')}. The plan uses day numbers until the crew confirms one.</p>}
          </Q>
        )}
      </section>

      {detailsDone && (
        <>
          <h2 className="sechead">Paddlers</h2>
          <p className="secexplain">Add everyone who's coming, including yourself. Pick people with a profile, or type a name or an email: an email address gets an invitation when you create the plan.</p>
          <section className="card">
            {(
              <ol className="crewrows">
                {a.crew.map((r, i) => {
                  const prof = rowProfile(r);
                  return (
                    <li key={i}>
                      {r.mode === 'me' ? (
                        <div className="row wrap">{me ? <><Avatar name={me.name} photo={me.photo} size={28} /> <strong>{me.name}</strong> <span className="muted small">(you, trip planner)</span></> : <input placeholder="Your name" value={r.name || ''} onChange={(e) => setRow(i, { name: e.target.value })} />}
                          {prof?.fleet?.length ? <BoatPick prof={prof} paddling={a.paddling} value={r.boatId} onChange={(boatId) => setRow(i, { boatId })} /> : null}
                        </div>
                      ) : (
                        <div className="row wrap">
                          <NamePicker row={r} connections={connections} partners={partners} partnerIds={me?.partners || []} taken={a.crew.filter((x, j) => j !== i && x.profileId).map((x) => x.profileId!)} onChange={(p) => setRow(i, p)} />
                          {prof && <span className="muted small">{skillSummary(prof)}</span>}
                          {prof?.fleet?.length ? <BoatPick prof={prof} paddling={a.paddling} value={r.boatId} onChange={(boatId) => setRow(i, { boatId })} /> : null}
                        </div>
                      )}
                      {r.mode === 'person' && r.name?.trim() && EMAIL.test(r.name.trim()) && <p className="indent muted small">📧 An invitation will be sent to {r.name.trim()} when you create the Trip Plan.</p>}
                      {r.mode === 'person' && r.name?.trim() && !EMAIL.test(r.name.trim()) && (
                        <div className="indent">
                          <div className="radios inline">
                            <label className={'radio' + (r.how === 'manual' ? ' on' : '')}><input type="radio" checked={r.how === 'manual'} onChange={() => setRow(i, { how: 'manual' })} /> Fill this person's details manually</label>
                            <label className={'radio' + (r.how === 'invite' ? ' on' : '')}><input type="radio" checked={r.how === 'invite'} onChange={() => setRow(i, { how: 'invite' })} /> Invite this person to create a profile</label>
                          </div>
                          {r.how === 'manual' && <div className="row wrap"><input type="tel" placeholder="Phone (optional)" value={r.phone || ''} onChange={(e) => setRow(i, { phone: e.target.value })} /><input type="email" placeholder="Email (optional)" value={r.email || ''} onChange={(e) => setRow(i, { email: e.target.value })} /></div>}
                          {r.how === 'invite' && <><input type="email" placeholder="Their email" aria-label={`Email for ${r.name}`} value={r.email || ''} onChange={(e) => setRow(i, { email: e.target.value })} /><p className="muted small">An invitation goes to them when you create the Trip Plan.</p></>}
                        </div>
                      )}
                      {r.mode !== 'me' && <button type="button" className="icon-btn sm crew-remove" aria-label={`Remove ${rowName(r, i)}`} title="Remove" onClick={() => removeRow(i)}>✕</button>}
                    </li>
                  );
                })}
              </ol>
            )}
            <button type="button" className="tonal" onClick={addRow}>+ Add a paddler</button>
            {a.crew.some((r) => r.boatId) && <p className="muted small">Boats picked here are a starting point for the boat plan. Each paddler can change theirs.</p>}

            {q8 && (
              <Q label={num() + 'Are any of the paddlers under the age of 18?'} hint="Each child is listed under the paddler responsible for them (one adult can be responsible for several).">
                <YesNo value={a.children} onChange={(children) => set({ children })} />
                {a.children === 'yes' && (
                  <div className="indent">
                    {a.crew.map((r, i) => named(r) && <Family key={i} kind="child" who={rowName(r, i)} row={r} prof={rowProfile(r)} onRow={(p) => setRow(i, p)} onAddToProfile={(x) => addToProfile(r, 'kids', x)} />)}
                    {!a.crew.some(named) && <p className="muted small">Name the paddlers above first.</p>}
                  </div>
                )}
              </Q>
            )}
            {q9 && (
              <Q label={num() + 'Is anyone bringing a dog?'}>
                <Choice value={a.dogs === 'yes' ? 'Yes' : a.dogs === 'no' ? 'No' : a.dogs === 'unknown' ? 'Unknown' : ''} options={['Yes', 'No', 'Unknown']} onChange={(v) => set({ dogs: v === 'Yes' ? 'yes' : v === 'No' ? 'no' : v === 'Unknown' ? 'unknown' : '' })} />
                {a.dogs === 'yes' && (
                  <div className="indent">
                    {a.crew.map((r, i) => named(r) && <Family key={i} kind="dog" who={rowName(r, i)} row={r} prof={rowProfile(r)} onRow={(p) => setRow(i, p)} onAddToProfile={(x) => addToProfile(r, 'dogs', x)} />)}
                  </div>
                )}
                {a.dogs === 'unknown' && <p className="muted small">It goes on Trip decisions (My details) for each paddler to answer.</p>}
              </Q>
            )}
            {q10 && (
              <Q label={num() + 'Do any paddlers have different travel plans than what you\'ve identified above?'} hint="For example, someone joins camp a day late, or stays on after the others leave.">
                <YesNo value={a.diffTravel} onChange={(diffTravel) => set({ diffTravel })} />
                {a.diffTravel === 'yes' && (
                  <div className="indent">
                    <p className="small">Who's coming or going at different times?</p>
                    {a.crew.map((r, i) => (
                      <div key={i} className="difftravel">
                        <label className="check"><input type="checkbox" checked={!!r.diff} onChange={(e) => setRow(i, { diff: e.target.checked })} /> {rowName(r, i)}</label>
                        {r.diff && (
                          <div className="indent grid2 tight">
                            <label className="small">Alternative start
                              <select value={r.arriveCal ?? ''} onChange={(e) => setRow(i, { arriveCal: e.target.value === '' ? undefined : +e.target.value })}><option value="">Same as everyone</option>{cal.map((d, k) => <option key={k} value={k}>Arrives {d.date || `day ${k + 1}`}: {d.label}</option>)}</select>
                              <input placeholder="Details, e.g. drives up Saturday night" value={r.altStart || ''} onChange={(e) => setRow(i, { altStart: e.target.value })} />
                            </label>
                            <label className="small">Alternative end
                              <select value={r.leaveCal ?? ''} onChange={(e) => setRow(i, { leaveCal: e.target.value === '' ? undefined : +e.target.value })}><option value="">Same as everyone</option>{cal.map((d, k) => <option key={k} value={k}>Leaves {d.date || `day ${k + 1}`}: {d.label}</option>)}</select>
                              <input placeholder="Details, e.g. stays two extra nights" value={r.altEnd || ''} onChange={(e) => setRow(i, { altEnd: e.target.value })} />
                            </label>
                          </div>
                        )}
                      </div>
                    ))}
                    <p className="muted small">The itinerary shows who arrives and leaves each day (with an additional itinerary for anyone staying on), and the menu cooks for the number of people at camp each day.</p>
                  </div>
                )}
              </Q>
            )}
          </section>
        </>
      )}

      {partsDone && (
        <>
          <h2 className="sechead">Logistics</h2>
          <p className="secexplain">The following questions will help tailor your trip plans. You will be able to adjust these answers later.</p>
          <section className="card">
            <Q label={num() + 'Do you have a reservation to build your itinerary around?'} hint="A campsite, a backcountry permit, a lodge or a shuttle.">
              <YesNo value={a.reservation} onChange={(reservation) => set({ reservation, resvList: reservation === 'yes' && !resvList.length ? [{ id: uid() }] : resvList })} />
              {a.reservation === 'yes' && (
                <div className="indent">
                  {resvList.map((r, k) => (
                    <div key={r.id} className="resvcard">
                      <div className="row spread"><strong>Reservation {k + 1}</strong>{resvList.length > 1 && <button className="ghost small" onClick={() => set({ resvList: resvList.filter((x) => x.id !== r.id) })}>Remove</button>}</div>
                      <ReservationForm value={r} onChange={(nr) => set({ resvList: resvList.map((x) => (x.id === r.id ? nr : x)) })} />
                    </div>
                  ))}
                  {resvConflicts(resvList, cal).length > 0 && <p className="warn small">Looks like you may have a conflict here. Please ensure all reservation details are correct. <span className="muted">({resvConflicts(resvList, cal).join('; ')})</span></p>}
                  <button className="small" onClick={() => set({ resvList: [...resvList, { id: uid() }] })}>+ Add another reservation</button>
                  <p className="muted small">Add any trip related reservation details here to be saved in Trip details.</p>
                </div>
              )}
            </Q>
            <Q label={num() + 'Will you need to rent any canoes?'}>
              <Choice value={a.rentCanoes === 'yes' ? 'Yes' : a.rentCanoes === 'no' ? 'No' : a.rentCanoes === 'unknown' ? 'Unknown' : ''} options={['Yes', 'No', 'Unknown']} onChange={(v) => set({ rentCanoes: v === 'Yes' ? 'yes' : v === 'No' ? 'no' : v === 'Unknown' ? 'unknown' : '' })} />
              {a.rentCanoes === 'yes' && (
                <div className="indent">
                  <Q label="Do you already have a reservation?">
                    <YesNo value={a.rentBooked} onChange={(rentBooked) => set({ rentBooked })} />
                  </Q>
                  {a.rentBooked === 'yes' && <RentalForm value={a.rental || {}} onChange={(rental) => set({ rental })} />}
                  {a.rentBooked === 'no' && <p className="muted small">Booking the canoes goes on your Trip decisions (My details), with rental outfitters for this river and a form for the reservation once it's booked.</p>}
                </div>
              )}
              {a.rentCanoes === 'unknown' && <p className="muted small">It goes on Trip decisions (My details): each paddler says whether they need a rental canoe.</p>}
            </Q>
            <Q label={num() + 'Do you plan to have shared tents or individual tents?'}>
              <Choice value={a.tents === 'shared' ? 'Shared tents' : a.tents === 'individual' ? 'Individual tents' : ''} options={['Shared tents', 'Individual tents']} onChange={(v) => set({ tents: v === 'Shared tents' ? 'shared' : v === 'Individual tents' ? 'individual' : undefined })} />
              {a.tents === 'individual' && <p className="muted small">The gear list asks each person to bring their own tent.</p>}
              {a.tents === 'shared' && <TentPlanner crew={a.crew} names={a.crew.map(rowName)} tents={a.tentList || []} onChange={(tentList) => set({ tentList })} />}
            </Q>
            {a.tripType === 'Expedition' && (
              <Q label={num() + 'Do you want to incorporate a rest day?'}>
                <YesNo value={a.restDay} onChange={(restDay) => set({ restDay })} />
                {a.restDay === 'yes' && (
                  <div className="indent">
                    <select aria-label="Rest day" value={a.restDayIdx ?? ''} onChange={(e) => set({ restDayIdx: e.target.value === '' ? undefined : +e.target.value })}>
                      <option value="">Which day?</option>
                      {Array.from({ length: days }, (_, i) => i).filter((i) => i > 0 && i < days - 1).map((i) => <option key={i} value={i}>Day {i + 1} on the water</option>)}
                    </select>
                    {days < 3 && <p className="muted small">A rest day needs at least 3 days on the water.</p>}
                  </div>
                )}
              </Q>
            )}
          </section>
        </>
      )}

      {logisticsDone && (
        <section className="card">
          <h2>Ready to create your trip plan for {a.name?.trim() || defaultTripName(a)}</h2>
          <ul className="small">
            <li>{cal.length} day{cal.length === 1 ? '' : 's'} in all{calendarRange(cal) ? `: ${calendarRange(cal)}` : a.dateRanges?.length ? `, dates to vote on: ${a.dateRanges.map(fmtRange).join('; ')}` : ', dates not set yet'}</li>
            <li>{a.crew.length} paddler{a.crew.length === 1 ? '' : 's'}; invitations go to {inviteCount(a)} of them</li>
            {a.children === 'yes' && <li>Children: {a.crew.flatMap((r, i) => (r.kids || []).map((k) => `${k.name} (with ${rowName(r, i)})`)).join(', ') || 'none named yet'}</li>}
            {a.dogs === 'yes' && <li>Dogs: {a.crew.flatMap((r, i) => (r.dogs || []).map((d) => `${d.name} (with ${rowName(r, i)})`)).join(', ') || 'none named yet'}</li>}
            {a.crew.some((r) => r.diff) && <li>Different travel plans: {a.crew.map((r, i) => (r.diff ? rowName(r, i) : '')).filter(Boolean).join(', ')}</li>}
            {a.reservation === 'yes' && <li>Reservations: {resvList.length} (saved in Trip details)</li>}
            {a.rentCanoes === 'yes' && <li>Canoe rental: {a.rentBooked === 'yes' ? `${a.rental?.boats || '?'} boat(s) from ${a.rental?.company || 'the outfitter'}` : 'still to book (on Trip decisions)'}</li>}
            <li>Tents: {a.tents === 'shared' ? `shared (${(a.tentList || []).length} tent${(a.tentList || []).length === 1 ? '' : 's'} set up so far)` : 'everyone brings their own'}</li>
            {a.restDay === 'yes' && a.restDayIdx != null && <li>Rest day: day {a.restDayIdx + 1} on the water</li>}
          </ul>
          <button className="primary big" onClick={create}>Create trip plan</button>
        </section>
      )}
      <footer className="muted small foot">Split Rock Outdoors Trip planner {VERSION_LABEL}</footer>
    </div>
  );
}

const inviteCount = (a: PlanAnswers) => a.crew.filter((r) => (r.mode === 'connection' && r.profileId) || (r.mode === 'person' && r.how !== 'manual' && r.email?.trim())).length;
export const fmtRange = (r: { start: string; end: string }) => {
  const f = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  return r.start === r.end ? f(r.start) : `${f(r.start)} to ${f(r.end)}`;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Type a name or pick from the list. The list shows your paddling partners (people you've tripped
 * with or marked as partners); as you type, your friends are suggested too. Typing an email address
 * means an invitation goes to that address when the trip plan is created.
 */
function NamePicker({ row, connections, partners, partnerIds, taken, onChange }: { row: CrewRow; connections: { id: string; p: Profile }[]; partners: Record<string, number>; partnerIds: string[]; taken: string[]; onChange: (p: Partial<CrewRow>) => void }) {
  const [open, setOpen] = useState(false);
  const chosen = row.mode === 'connection' && row.profileId ? connections.find((c) => c.id === row.profileId) : undefined;
  const text = chosen ? chosen.p.name : row.name || '';
  const q = text.trim().toLowerCase();
  const isPartner = (id: string) => !!partners[id] || partnerIds.includes(id);
  const free = connections.filter((c) => !taken.includes(c.id));
  const list = chosen || !q
    ? free.filter((c) => isPartner(c.id)).sort((x, y) => (partners[y.id] || 0) - (partners[x.id] || 0))
    : free.filter((c) => c.p.name.toLowerCase().includes(q)).sort((x, y) => +isPartner(y.id) - +isPartner(x.id));
  return (
    <div className="namepick">
      <input placeholder="Profile name or email" value={text} aria-label="Paddler name"
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          const v = e.target.value;
          const exact = free.find((c) => c.p.name.toLowerCase() === v.trim().toLowerCase());
          if (exact) onChange({ mode: 'connection', profileId: exact.id, name: undefined, how: undefined });
          else if (EMAIL.test(v.trim())) onChange({ mode: 'person', profileId: undefined, name: v, email: v.trim(), how: 'invite', boatId: undefined });
          else onChange({ mode: 'person', profileId: undefined, name: v, boatId: undefined, ...(row.how === 'invite' && row.email === row.name?.trim() ? { email: undefined, how: undefined } : {}) });
          setOpen(true);
        }} />
      {chosen && <span className="tag ok">profile</span>}
      {open && list.length > 0 && (
        <ul className="namelist" role="listbox">
          {!q && <li className="muted small listhead">Paddling partners</li>}
          {list.slice(0, 8).map((c) => (
            <li key={c.id}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange({ mode: 'connection', profileId: c.id, name: undefined, how: undefined }); setOpen(false); }}>
              <Avatar name={c.p.name} photo={c.p.photo} size={22} /> {c.p.name} {partners[c.id] ? <span className="muted small">· paddled together {partners[c.id]} time{partners[c.id] === 1 ? '' : 's'}</span> : isPartner(c.id) ? <span className="muted small">· paddling partner</span> : <span className="muted small">· friend</span>}
            </button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A boat from the person's My fleet (optional). */
function BoatPick({ prof, value, onChange, paddling }: { prof: Profile; value?: string; onChange: (v: string) => void; paddling?: string }) {
  return (
    <select className="boatpick" aria-label="Boat" value={value || ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">Boat: leave blank</option>
      {(prof.fleet || []).map((b) => <option key={b.id} value={b.id} disabled={!okForTrip(b, paddling)}>🛶 {boatTitle(prof.name, b)}{!okForTrip(b, paddling) ? ' (flat water boat: not for whitewater)' : ''}</option>)}
    </select>
  );
}

/** Children (or dogs) nested under one participant: theirs from their profile, or added here. */
function Family({ kind, who, row, prof, onRow, onAddToProfile }: { kind: 'child' | 'dog'; who: string; row: CrewRow; prof?: Profile; onRow: (p: Partial<CrewRow>) => void; onAddToProfile?: (x: any) => void }) {
  const picked = (kind === 'child' ? row.kids : row.dogs) || [];
  const saved = ((kind === 'child' ? prof?.kids : prof?.dogs) || []) as (Child & Dog)[];
  const extras = picked.filter((x) => !saved.some((s) => s.id === x.id));
  const list = [...saved, ...extras];
  const [open, setOpen] = useState(picked.length > 0);
  // The newest list (a child added and ticked in one go arrives as two calls before the next render).
  const latest = useRef(list);
  latest.current = list;
  const setPicked = (ids: string[], l = latest.current) => onRow(kind === 'child' ? { kids: l.filter((x) => ids.includes(x.id)) as Child[] } : { dogs: l.filter((x) => ids.includes(x.id)) as Dog[] });
  return (
    <div className="nested">
      <div className="row spread wrap">
        <strong>{who}</strong>
        {!open ? <button className="small" onClick={() => setOpen(true)}>{kind === 'child' ? '+ Responsible for a child' : '+ Bringing a dog'}</button> : <span className="muted small">{picked.length ? picked.map((x) => x.name).join(', ') : kind === 'child' ? 'no children' : 'no dog'}</span>}
      </div>
      {open && (
        <FamilyEditor kind={kind} list={list} picked={picked.map((x) => x.id)} askProfile={prof ? who : undefined} onAddToProfile={onAddToProfile}
          onChange={(l) => {
            // New children and dogs stay with this plan; "Add to profile?" saves them for next time.
            latest.current = l;
            setPicked(picked.map((x) => x.id).filter((id) => l.some((y) => y.id === id)), l);
            const fresh = l.filter((x) => !list.some((y) => y.id === x.id));
            if (fresh.length) setPicked([...picked.map((x) => x.id), ...fresh.map((x) => x.id)], l);
          }}
          onPick={(ids) => setPicked(ids)} />
      )}
    </div>
  );
}

/** Suggested dates: tap a first and last day to add a range; as many ranges as you like. */
function DateRangePicker({ ranges, onChange, length }: { ranges: DateRange[]; onChange: (r: DateRange[]) => void; length: number }) {
  const today = new Date();
  // Late in the year, start at next June (paddling season); otherwise this month.
  const [month, setMonth] = useState(() => (today.getMonth() > 8 ? new Date(today.getFullYear() + 1, 5, 1) : new Date(today.getFullYear(), today.getMonth(), 1)));
  const [first, setFirst] = useState('');
  const iso = (d: Date) => d.toLocaleDateString('en-CA');
  const startDow = (month.getDay() + 6) % 7; // Monday first
  const dim = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(startDow).fill(null), ...Array.from({ length: dim }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  const inRange = (d: string) => ranges.findIndex((r) => d >= r.start && d <= r.end);
  const tap = (d: string) => {
    if (!first) return setFirst(d);
    const [s, e] = d < first ? [d, first] : [first, d];
    onChange([...ranges, { id: uid(), start: s, end: e }].sort((x, y) => x.start.localeCompare(y.start)));
    setFirst('');
  };
  return (
    <div className="rangepick">
      <div className="row spread">
        <button className="ghost small" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month">‹</button>
        <strong>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
        <button className="ghost small" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month">›</button>
      </div>
      <div className="calgrid">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="dow">{d}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const k = iso(d);
          const r = inRange(k);
          return <button key={i} type="button" className={'calday' + (r >= 0 ? ` on r${r % 4}` : '') + (k === first ? ' first' : '')} onClick={() => tap(k)} aria-label={k}>{d.getDate()}</button>;
        })}
      </div>
      <p className="muted small">{first ? `Starts ${fmtRange({ start: first, end: first })}: now tap the last day.` : `Tap the first day of a range${length ? ` (the trip is ${length} day${length === 1 ? '' : 's'} with travel)` : ''}.`}</p>
      {ranges.length > 0 && (
        <ul className="ranges">
          {ranges.map((r, i) => <li key={r.id}><span className={'swatch r' + (i % 4)} /> {fmtRange(r)} <button className="ghost small" aria-label="Remove" onClick={() => onChange(ranges.filter((x) => x.id !== r.id))}>✕</button></li>)}
        </ul>
      )}
    </div>
  );
}

/** Attach a confirmation (picture or PDF), kept with the trip. */
export function AttachField({ value, onChange, label }: { value?: Attachment; onChange: (f?: Attachment) => void; label: string }) {
  // v0.131: an SRO-style picker in place of the browser's grey "Choose File" box.
  const read = async (f0?: File) => { const f = await cropImage(f0); if (!f) return; const rd = new FileReader(); rd.onload = () => onChange({ name: f.name, type: f.type, url: String(rd.result) }); rd.readAsDataURL(f); };
  return (
    <div className="attach">
      <p className="small attach-help">{label}</p>
      {value ? (
        <div className="attach-chip">
          <span aria-hidden="true">{value.type === 'application/pdf' ? '📄' : '🖼'}</span>
          <span className="attach-name">{value.name}</span>
          <label className="text-btn small attach-swap">Replace<input type="file" accept="image/*,application/pdf" hidden onChange={(e) => { read(e.target.files?.[0]); e.target.value = ''; }} /></label>
          <button type="button" className="text-btn small" onClick={() => onChange(undefined)}>Remove</button>
        </div>
      ) : (
        <label className="button outlined small attach-pick">
          <span aria-hidden="true">📎</span> Choose a picture or PDF
          <input type="file" accept="image/*,application/pdf" hidden onChange={(e) => { read(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      )}
      {!value && <DriveButton pdf onFiles={(fs) => read(fs[0])} />}
    </div>
  );
}

export function ReservationForm({ value, onChange, people }: { value: Reservation; onChange: (r: Reservation) => void; people?: { id: string; name: string }[] }) {
  const set = (p: Partial<Reservation>) => onChange({ ...value, ...p });
  return (
    <div className="form">
      <div className="row wrap">
        <label className="small">Type <select value={value.kind || ''} onChange={(e) => set({ kind: e.target.value })}><option value="">Choose…</option>{RESV_KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
        <label className="small">What <input value={value.what || ''} placeholder={value.kind === 'Accommodation' ? 'e.g. Motel, cabin, friend\'s place' : 'e.g. Interior camping permit'} onChange={(e) => set({ what: e.target.value })} /></label>
        <label className="small">Where <input value={value.where || ''} placeholder="Address or place name" onChange={(e) => set({ where: e.target.value })} /></label>
      </div>
      <label className="small">Reservation number <input value={value.number || ''} onChange={(e) => set({ number: e.target.value })} /></label>
      <div className="row wrap">
        <label className="small">Cost ($) <input className="short" type="number" min={0} disabled={!!value.noCost} value={value.cost ?? ''} onChange={(e) => set({ cost: e.target.value ? +e.target.value : undefined })} /></label>
        <label className="check small"><input type="checkbox" checked={!!value.noCost} onChange={(e) => set({ noCost: e.target.checked, ...(e.target.checked ? { cost: undefined } : {}) })} /> No cost</label>
        {people && people.length > 0 && <label className="small">Paid by <select value={value.paidBy || ''} onChange={(e) => set({ paidBy: e.target.value })}><option value="">Who paid?</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      </div>
      <div className="fieldlabel small"><strong>Reservation details</strong></div>
      <div className="row wrap">
        <label className="small">Start <input type="date" value={value.start || ''} onChange={(e) => set({ start: e.target.value })} /></label>
        <label className="small">Finish <input type="date" value={value.end || ''} min={value.start || undefined} onChange={(e) => set({ end: e.target.value })} /></label>
        <label className="small">Site number(s) <input value={value.sites || ''} placeholder="e.g. 12, 14" onChange={(e) => set({ sites: e.target.value })} /></label>
      </div>
      <AttachField value={value.file} onChange={(file) => set({ file })} label="Attach the confirmation (picture or PDF). Reservation details will be saved in your Trip details." />
    </div>
  );
}

export function RentalForm({ value, onChange }: { value: Rental; onChange: (r: Rental) => void }) {
  const set = (p: Partial<Rental>) => onChange({ ...value, ...p });
  return (
    <div className="indent form rentalform">
      <div className="row wrap">
        <label className="small">Number of boats <input className="tiny" type="number" min={1} value={value.boats ?? ''} onChange={(e) => set({ boats: e.target.value ? +e.target.value : undefined })} /></label>
        <label className="small">Rental company <input value={value.company || ''} onChange={(e) => set({ company: e.target.value })} /></label>
        <label className="small">Rental cost ($) <input className="short" type="number" min={0} value={value.cost ?? ''} onChange={(e) => set({ cost: e.target.value ? +e.target.value : undefined })} /></label>
      </div>
      <div className="row wrap">
        <label className="small">Pick-up location <input value={value.pickup || ''} placeholder="Address or place name" onChange={(e) => set({ pickup: e.target.value })} /></label>
        <label className="small">Pick-up time <QuarterDateTime value={value.pickupTime} onChange={(v) => set({ pickupTime: v })} /></label>
      </div>
      <div className="row wrap">
        <label className="small">Drop-off location <input value={value.dropoff || ''} placeholder="Address or place name" onChange={(e) => set({ dropoff: e.target.value })} /></label>
        <label className="small">Drop-off time <QuarterDateTime value={value.dropoffTime} onChange={(v) => set({ dropoffTime: v })} /></label>
      </div>
      <AttachField value={value.file} onChange={(file) => set({ file })} label="Attach the confirmation (picture or PDF). Rental details will be saved in your Trip details." />
    </div>
  );
}

/** Shared tents in Plan Your Trip: whose tent, how many it sleeps, and who's in it. */
function TentPlanner({ crew, names, tents, onChange }: { crew: CrewRow[]; names: string[]; tents: PlanTent[]; onChange: (t: PlanTent[]) => void }) {
  const placed = new Set(tents.flatMap((t) => [t.owner, ...t.occupants]));
  return (
    <div className="indent">
      <p className="muted small">Add people to your tent now, or make this decision later.</p>
      {tents.map((t, k) => (
        <div key={k} className="tentrow">
          <strong>⛺ {names[t.owner]}'s tent</strong> <label className="small">sleeps <input className="tiny" type="number" min={1} max={8} value={t.capacity} onChange={(e) => onChange(tents.map((x, j) => (j === k ? { ...x, capacity: Math.max(1, +e.target.value || 1), occupants: x.occupants.slice(0, Math.max(0, (+e.target.value || 1) - 1)) } : x)))} /></label>
          <button className="ghost small" onClick={() => onChange(tents.filter((_, j) => j !== k))}>Remove</button>
          <div className="row wrap">
            {Array.from({ length: t.capacity - 1 }, (_, s) => (
              <select key={s} value={t.occupants[s] ?? ''} aria-label={`Spot ${s + 2}`} onChange={(e) => { const occ = [...t.occupants]; if (e.target.value === '') occ.splice(s, 1); else occ[s] = +e.target.value; onChange(tents.map((x, j) => (j === k ? { ...x, occupants: occ.filter((o) => o != null) } : x))); }}>
                <option value="">Open spot</option>
                {crew.map((_, i) => <option key={i} value={i} disabled={placed.has(i) && t.occupants[s] !== i}>{names[i]}</option>)}
              </select>
            ))}
          </div>
        </div>
      ))}
      <select value="" aria-label="Add a tent" onChange={(e) => e.target.value !== '' && onChange([...tents, { owner: +e.target.value, capacity: 2, occupants: [] }])}>
        <option value="">+ Add a tent: whose is it?</option>
        {crew.map((_, i) => <option key={i} value={i} disabled={tents.some((t) => t.owner === i)}>{names[i]}</option>)}
      </select>
    </div>
  );
}

function AccessPick({ label, options, value, onChange, river, kind, other }: { label: string; options: AccessOption[]; value?: string; onChange: (v: string) => void; river: River; kind: 'put-in' | 'take-out'; other?: AccessOption }) {
  return (
    <div className="q sub">
      <div className="qlabel"><span>{label}</span></div>
      <div className="radios">
        {options.map((o) => (
          <label key={o.id} className={'radio' + (value === o.id ? ' on' : '')}>
            <input type="radio" checked={value === o.id} onChange={() => onChange(o.id)} /> <span><strong>{o.name}</strong>{o.typical && <span className="tag">usual</span>}<div className="small accessline">{accessLine(o, river, kind, other)}</div>{o.note && <div className="muted small">{o.note}</div>}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function CalendarList({ days }: { days: ReturnType<typeof tripCalendar> }) {
  return (
    <ol className="calendar">
      {days.map((d, i) => (
        <li key={i} className={'cal-' + d.kind}><span className="calicon">{d.kind === 'river' ? '🛶' : '🚗'}</span> <strong>{d.date || `Day ${i + 1}`}</strong> <span>{d.label}</span></li>
      ))}
    </ol>
  );
}

/** After Create trip plan: a pop-up over the plan with the invitations and where to go next. */
function Created({ tripId, name, invites, plannerName }: { tripId: string; name: string; invites: Invite[]; filled: { meals: number; gear: number; tasks: number; days: number }; plannerName?: string }) {
  const emails = invites.map((i) => i.email).filter(Boolean) as string[];
  const store = getTripMeta(tripId);
  return (
    <div className="home plantrip">
      <div className="modalback" role="dialog" aria-modal="true" aria-label="Trip plan created">
        <section className="card modal">
          <h2>✓ Your trip plan for {name} is created</h2>
          <p>It's saved to your profile and your home page. The itinerary, menu, gear list and prep checklist are filled in to start.</p>
          {invites.length > 0 && (
            <>
              <p className="small"><strong>Invitations ({invites.length}):</strong> {invites.map((i) => i.name && i.name !== i.email ? i.name : i.email).join(', ')}</p>
              {emails.length > 0 && <a className="button small" href={inviteMailto({ id: tripId, name, from: plannerName, dates: store.dates, river: store.river }, emails)}>📧 Send the email invitations</a>}
              <p className="muted small">Invitations to connections are waiting in their Join trip page. Emails can't go out from the app itself until it's hosted, so the button opens the invitation in your mail app, ready to send.</p>
            </>
          )}
          <div className="row wrap modalbtns">
            <button onClick={() => go('')}>Return to the start page</button>
            <button className="primary" onClick={() => go(`trip/${tripId}/overview`)}>Start Adding Trip details</button>
          </div>
        </section>
      </div>
    </div>
  );
}

function getTripMeta(tripId: string) {
  const m = getStore(tripId).get<any>('meta', 'trip') || {};
  const cal = tripCalendar(m);
  return { dates: calendarRange(cal), river: riverById(m.riverId).name };
}


/** Total km, rapids (Class I and above) and required portages between the chosen put-in and take-out. */
export function RouteStats({ riverId, putInId, takeOutId }: { riverId: string; putInId: string; takeOutId: string }) {
  const st = useMemo(() => routeStats(riverId, putInId, takeOutId), [riverId, putInId, takeOutId]);
  if (!st) return <div className="statbar"><span className="muted small">Distance, rapids and portages for this stretch will show once its route line is mapped.</span></div>;
  return (
    <div className="statbar" aria-label="Route stats">
      <div><b>{st.km.toFixed(st.km < 10 ? 1 : 0)}</b><span>Total KMs</span></div>
      <div><b>{st.loop ? '–' : st.rapids.length}</b><span>Estimated Rapids (CI and above){st.unrated > 0 && <><br />{st.unrated} not yet rated</>}</span></div>
      <div><b>{st.loop ? '–' : st.portages.length}</b><span>Required portages</span></div>
    </div>
  );
}
