import { FireCard, WaterCard, WeatherCard, useIsLeader } from './Dashboard';
import { SafetyPage } from './Logistics';
import { Fragment, useState } from 'react';
import { useItin } from '../lib/useItin';
import { Field } from '../components/itin';
import { hasCoords, placeUrl } from '../lib/places';
import { EditIcon, PersonSelect } from '../components/ui';
import { isFlat, useTripCtx } from '../lib/trip';
import { tripCalendar, calendarRange } from '../lib/calendar';
import { Comments } from '../components/Comments';
import { RichText } from '../components/RichText';
import { withDistUnit } from '../lib/units';
import { Dialog, TextField } from '../components/m3';
import { CalendarList } from './PlanTrip';
import type { River } from '../data/rivers';

/**
 * Trip info (v0.23): everything about the river and route, typed in by the crew.
 * It replaced River Details, which pulled its text from splitrockoutdoors.ca.
 * Saved text reads as a laid-out page; each card has a pencil that opens its fields.
 */

export type TripInfo = Record<string, string>;

type InfoField = { key: string; label: string; /** The label on the card, when it differs from the form's. */ shownAs?: string; multiline?: boolean; hint?: string; type?: string; short?: boolean; legacy?: boolean; hazards?: boolean };
type InfoSection = { id: string; title: string; icon: string; blurb: string; fields: InfoField[]; wide?: boolean };

export const INFO_SECTIONS: InfoSection[] = [
  {
    id: 'about', title: 'About the trip', icon: '🏞', wide: true,
    blurb: 'What the trip is, in a few lines.',
    fields: [
      { key: 'river', label: 'River or area', short: true },
      { key: 'region', label: 'Region or park', short: true },
      { key: 'difficulty', label: 'Difficulty', hint: 'For example: Class II–III with optional Class IV', short: true },
      { key: 'distance', label: 'Paddling distance (km)', shownAs: 'Paddling distance', short: true, type: 'text' },
      { key: 'portageCount', label: '# of portages', short: true, type: 'text' },
      { key: 'rapidCount', label: '# of rapids', short: true, type: 'text' },
      { key: 'summary', label: 'Description', multiline: true, hint: 'What makes this trip special. Start a line with "-" for a bulleted list.' },
    ],
  },
  {
    id: 'access', title: 'Getting there', icon: '🚗',
    blurb: 'Put-in, take-out, shuttle and parking.',
    fields: [
      { key: 'putIn', label: 'Put-in' },
      { key: 'takeOut', label: 'Take-out' },
      { key: 'shuttle', label: 'Shuttle plan', multiline: true },
      { key: 'parking', label: 'Parking', multiline: true },
      { key: 'directions', label: 'Directions and drive time', multiline: true },
    ],
  },
  {
    id: 'water', title: 'Water level', icon: '🌊',
    blurb: 'Where to check the level and what is a good level.',
    fields: [
      { key: 'gaugeName', label: 'Gauge name', hint: 'For example: Petawawa River near Petawawa' },
      { key: 'gaugeId', label: 'Water Office station number', hint: 'For example: 02KB001. Shows the live level on the trip home page.', short: true },
      { key: 'gaugeUrl', label: 'Link to the gauge', type: 'url' },
      { key: 'goodLevel', label: 'Good levels', multiline: true, hint: 'For example:\n- Under 20 m³/s: bony\n- 20–60 m³/s: good\n- Over 80 m³/s: high, experts only' },
    ],
  },
  {
    id: 'hazards', title: 'Hazards on this trip', icon: '⚠', wide: true,
    blurb: 'What could go wrong out there, so everyone knows before they sign up.',
    fields: [
      { key: 'hazardList', label: 'Hazards', hazards: true },
      { key: 'hazards', label: 'Notes', multiline: true, hint: 'Anything more to know. Start a line with "-" for a bulleted list.' },
      // Older trips typed these in; they stay visible (and editable) while they have text (v0.100).
      { key: 'rapids', label: 'Rapids worth knowing', multiline: true, legacy: true },
      { key: 'portages', label: 'Portages', multiline: true, legacy: true },
    ],
  },

  {
    id: 'services', title: 'Outfitters and services', icon: '🛶',
    blurb: 'Rentals, shuttles, stores and places to eat.',
    fields: [
      { key: 'outfitters', label: 'Outfitters and rentals', multiline: true },
      { key: 'shuttles', label: 'Shuttle services', multiline: true },
      { key: 'nearby', label: 'Food, gas and groceries nearby', multiline: true },
    ],
  },

  {
    id: 'emergency', title: 'Emergency services', icon: '🛟', wide: true,
    blurb: 'Who to call and where to go if something goes wrong.',
    fields: [
      { key: 'hospital', label: 'Nearest hospital', multiline: true },
      { key: 'police', label: 'Police and search and rescue', multiline: true },
      { key: 'park', label: 'Park office or ranger', multiline: true },
      { key: 'cell', label: 'Cell coverage', multiline: true, hint: 'Where there is signal and where there is not.' },
      { key: 'evac', label: 'Evacuation points', multiline: true },
    ],
  },
];

export function useTripInfo() {
  const { store } = useTripCtx();
  const info = store.get<TripInfo>('info', 'main') || {};
  const set = (p: TripInfo) => store.put('info', 'main', { ...(store.get<TripInfo>('info', 'main') || {}), ...p });
  return { info, set };
}

export const sectionFilled = (info: TripInfo, s: InfoSection) => s.fields.some((f) => info[f.key]?.trim());

/** Common hazards to tick (v0.100); the crew can add their own as well. Stored one per line. */
export const HAZARD_PRESETS = ['Remote, with helicopter evacuations only', 'Large waterfalls', 'Level 4+ rapids', 'Forest fires'];
/** v0.127: flatwater trips swap the rapids for big water, wind and cold water. */
export const FLAT_HAZARD_PRESETS = ['Remote, with helicopter evacuations only', 'Big lake crossings / wind-bound days', 'Cold water', 'Large waterfalls', 'Forest fires'];
const HAZARD_ICONS: Record<string, string> = { 'Remote, with helicopter evacuations only': '🚁', 'Large waterfalls': '💧', 'Level 4+ rapids': '🌊', 'Forest fires': '🔥', 'Big lake crossings / wind-bound days': '💨', 'Cold water': '🥶' };
const hazardIcon = (h: string) => HAZARD_ICONS[h] || '⚠';
const hazardLines = (v?: string) => (v || '').split('\n').map((x) => x.trim()).filter(Boolean);

function HazardPicker({ value, onSave }: { value?: string; onSave: (v: string) => void }) {
  const { meta } = useTripCtx();
  const PRESETS = isFlat(meta) ? FLAT_HAZARD_PRESETS : HAZARD_PRESETS;
  const list = hazardLines(value);
  const [draft, setDraft] = useState('');
  const save = (l: string[]) => onSave(l.join('\n'));
  const toggle = (h: string, on: boolean) => save(on ? [...list, h] : list.filter((x) => x !== h));
  const custom = list.filter((x) => !PRESETS.includes(x));
  const add = () => { const t = draft.trim(); if (t && !list.includes(t)) save([...list, t]); setDraft(''); };
  return (
    <fieldset className="hazardpick">
      <legend>Hazards</legend>
      {PRESETS.map((h) => (
        <label key={h} className="check"><input type="checkbox" checked={list.includes(h)} onChange={(e) => toggle(h, e.target.checked)} /> {h}</label>
      ))}
      {custom.map((h) => (
        <label key={h} className="check"><input type="checkbox" checked onChange={() => toggle(h, false)} /> {h}</label>
      ))}
      <div className="row hazard-add">
        <input value={draft} placeholder="Add another hazard" aria-label="Add another hazard" onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button className="tonal small" type="button" onClick={add} disabled={!draft.trim()}>Add</button>
      </div>
    </fieldset>
  );
}

/**
 * The river's own emergency numbers and access points (v0.99), shown in the Emergency services card
 * until the crew types their own. Saving a field makes that field the trip's own.
 */
export function riverEmergencyDefaults(river: River, routeId?: string): TripInfo {
  const line = (e: River['emergencyServices'][number]) => `- ${e.name}: ${e.phone}${e.detail ? `. ${e.detail.replace(/\.$/, '')}.` : ''}`;
  const isHosp = (n: string) => /hospital|hôpital|health|clinic|clsc|santé|811/i.test(n);
  const isPark = (n: string) => /park|chutes|office/i.test(n) && !isHosp(n);
  const list = river.emergencyServices || [];
  const out: TripInfo = {};
  const hosp = list.filter((e) => isHosp(e.name));
  const park = list.filter((e) => isPark(e.name));
  const police = list.filter((e) => !isHosp(e.name) && !isPark(e.name));
  if (river.portageCount) out.portageCount = river.portageCount;
  // v0.120: the number of rapids depends on the route (e.g. Missinaibi from the lake or from Peterbell).
  const route = river.routes.find((r) => r.id === routeId) || river.routes[0];
  if (route?.rapidCount) out.rapidCount = route.rapidCount;
  if (hosp.length) out.hospital = hosp.map(line).join('\n');
  if (police.length) out.police = police.map(line).join('\n');
  if (park.length) out.park = park.map(line).join('\n');
  const seen = new Set<string>();
  const pts = [...(river.accessOptions?.putIns || []), ...(river.accessOptions?.takeOuts || [])]
    .filter((o) => o.place && hasCoords(o.place) && !seen.has(o.name) && seen.add(o.name));
  if (pts.length) out.evac = pts.map((o) => `- ${o.name}: ${o.place.lat.toFixed(5)}, ${o.place.lng.toFixed(5)}`).join('\n');
  return out;
}

/** The trip's info with the river's emergency details filling any empty emergency fields. */
export function withRiverDefaults(info: TripInfo, river: River, routeId?: string): TripInfo {
  const d = riverEmergencyDefaults(river, routeId);
  const out = { ...info };
  for (const k of Object.keys(d)) if (!info[k]?.trim()) out[k] = d[k];
  return out;
}

/** The section cards Route info shows (v0.88); the trip home ring counts these, so it can reach 100%. */
export function useShownInfoSections() {
  const { river } = useTripCtx();
  const { info } = useTripInfo();
  const hasGauge = !!(info.gaugeId || river.gauge.stationId || '').trim();
  return INFO_SECTIONS.filter((s) => s.id !== 'access' && s.id !== 'services' && !(s.id === 'water' && hasGauge));
}

export default function TripInfoPage() {
  const { meta, river } = useTripCtx();
  const { info: own, set } = useTripInfo();
  const info = withRiverDefaults(own, river, meta.routeId);
  const [open, setOpen] = useState<string | null>(null);
  const cal = tripCalendar(meta);
  const dates = calendarRange(cal);
  const riverDays = cal.filter((d) => d.kind === 'river').length;
  const filled = INFO_SECTIONS.filter((s) => sectionFilled(info, s)).length;
  const editing = INFO_SECTIONS.find((s) => s.id === open);
  // The live Water levels card above holds the gauge and good levels, so the empty section card goes (v0.46).
  const hasGauge = !!(info.gaugeId || river.gauge.stationId || '').trim();
  const about = INFO_SECTIONS.find((x) => x.id === 'about')!;
  const routeName = river.routes.find((r) => r.id === meta.routeId)?.name;
  const flat = isFlat(meta);
  // One Route info card. About the trip is drawn second from the top (v0.84); the rest sit in the grid.
  const card = (s: InfoSection, third?: boolean) => {
    const has = sectionFilled(info, s);
    return (
      <section key={s.id} className={'card info-card' + (s.wide && !third ? ' wide' : '') + (third ? ' third' : '') + (has || s.id === 'about' ? '' : ' empty') + (s.id === 'about' ? ' about-card' : '')} id={'info-' + s.id}>
        {/* v0.99: About the trip holds the trip dates too, in a second column on wide screens. */}
        <div className={s.id === 'about' ? 'about-cols' : 'info-col'}>
        <div className="about-main">
        <div className="info-head">
          <h3><span className="info-ic" aria-hidden="true">{s.icon}</span>{s.title}</h3>
          {has && <button className="icon-btn edit-ic" aria-label={`Edit ${s.title}`} title="Edit" onClick={() => setOpen(s.id)}><EditIcon /></button>}
        </div>
        {has ? (
          <dl className="info-dl">
            {s.fields.filter((f) => info[f.key]?.trim() && !(flat && f.key === 'rapidCount' && info[f.key] === withRiverDefaults({}, river, meta.routeId).rapidCount)).map((f, i, shown) => {
              // v0.108.6: the route sits in About the trip, just above the paddling distance.
              const at = s.fields.findIndex((x) => x.key === 'distance');
              const routeHere = s.id === 'about' && routeName && s.fields.indexOf(f) >= at && (i === 0 || s.fields.indexOf(shown[i - 1]) < at);
              return <Fragment key={f.key}>{routeHere && <><dt>Route</dt><dd>{routeName}</dd></>}{f.hazards ? (
              <div key={f.key} className="hazard-row">
                <ul className="hazardchips">{hazardLines(info[f.key]).map((h) => <li key={h}><span className="hz-ic" aria-hidden="true">{hazardIcon(h)}</span>{h}</li>)}</ul>
              </div>
            ) : (
              <Fragment key={f.key}>
                <dt>{f.shownAs || f.label}</dt>
                <dd>{f.type === 'url' ? <RichText text={info[f.key]} /> : f.multiline ? <RichText text={info[f.key]} /> : <RichText text={f.key === 'distance' ? withDistUnit(info[f.key]) : info[f.key]} className="inline" />}</dd>
              </Fragment>
            )}</Fragment>;
            })}
            {s.id === 'about' && routeName && !s.fields.some((f, i) => info[f.key]?.trim() && i >= s.fields.findIndex((x) => x.key === 'distance')) && <><dt>Route</dt><dd>{routeName}</dd></>}
          </dl>
        ) : (
          <div className="info-empty">
            <p className="muted">{s.blurb}</p>
            <button className="tonal" onClick={() => setOpen(s.id)}>Add {s.title.toLowerCase()}</button>
          </div>
        )}
        {s.id === 'emergency' && has && s.fields.some((f) => !own[f.key]?.trim() && info[f.key]) && (
          <p className="muted small info-src">Filled in from the river's saved details. Check the numbers before you go; the pencil lets you change them for this trip.</p>
        )}
        {s.id === 'about' && <TripKindRow />}
        {s.id === 'emergency' && <TripEmergencyPlan />}
        </div>
        {s.id === 'about' && <TripDatesPart />}
        </div>
        {s.id === 'about' && <TripNotesPart />}
        {has && s.id !== 'hazards' && <Comments thread={'info:' + s.id} label={s.title} />}
      </section>
    );
  };
  return (
    <div className="stack infopage">
      {card(about)}

      {/* Live conditions (v0.43, moved from Trip Home). */}
      <div className="cond-grid">
        <WeatherCard here />
        {!flat && <WaterCard here onEdit={() => setOpen('water')} />}
        <FireCard here />
        {/* v0.122: Hazards on this trip sits beside Fire danger, a third of the width. */}
        {card(INFO_SECTIONS.find((x) => x.id === 'hazards')!, true)}
      </div>

      <SafetyPage />

      <div className="info-grid">
        {INFO_SECTIONS.filter((s) => s.id !== 'about' && s.id !== 'access' && s.id !== 'services' && s.id !== 'hazards' && !(s.id === 'water' && (hasGauge || flat))).map((s) => card(s))}
        <ExternalResources />
      </div>

      <Dialog open={!!editing} onClose={() => setOpen(null)} title={editing?.title || ''} supporting={editing?.blurb} wide>
        {editing && (
          <div className="info-form">
            {editing.fields.filter((f) => (!f.legacy || info[f.key]?.trim()) && !(flat && f.key === 'rapidCount' && !own.rapidCount)).map((f) => f.hazards ? (
              <HazardPicker key={f.key} value={info[f.key]} onSave={(v) => set({ [f.key]: v })} />
            ) : (
              <TextField key={f.key} label={f.label} value={info[f.key]} multiline={f.multiline}
                supporting={f.hint ? <span className="prewrap">{f.hint}</span> : undefined} inputMode={f.type === 'url' ? 'url' : undefined}
                onSave={(v) => set({ [f.key]: v })} />
            ))}
          </div>
        )}
      </Dialog>
    </div>
  );
}

/**
 * External route resources (v0.101): links and notes about the route from elsewhere (the SRO route
 * page, the handbook, guidebooks). Moved from Pre-trip, where it was "Route resources"; same saved text.
 */
function ExternalResources() {
  const { store } = useTripCtx();
  const body = store.get<{ body: string }>('section', 'resources')?.body || '';
  const [open, setOpen] = useState(false);
  return (
    <section className={'card info-card wide' + (body.trim() ? '' : ' empty')} id="info-resources">
      <div className="info-head">
        <h3><span className="info-ic" aria-hidden="true">🔗</span>External route resources</h3>
        {body.trim() && <button className="icon-btn edit-ic" aria-label="Edit the external route resources" title="Edit" onClick={() => setOpen(true)}><EditIcon /></button>}
      </div>
      {body.trim() ? <RichText text={body} /> : (
        <div className="info-empty">
          <p className="muted">Links to route pages, guidebooks, maps and videos about this route.</p>
          <button className="tonal" onClick={() => setOpen(true)}>Add a resource</button>
        </div>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title="External route resources" supporting="Paste links and add a few words about each. One per line." wide>
        <TextField label="Resources" multiline value={body} onSave={(v) => store.put('section', 'resources', { body: v })} />
      </Dialog>
      {body.trim() && <Comments thread="checklist:resources" label="External route resources" />}
    </section>
  );
}

/** The trip's own emergency plan: GPS points, satellite messenger, home contact, overdue time and crew medical alerts. */
function TripEmergencyPlan() {
  const { river, people, meta } = useTripCtx();
  const { setup } = useItin();
  // Where the boats really go in and come out (v0.99): the trip's own put-in if it's a spot on the
  // water, otherwise the route's launch (for the Missinaibi train trips, the Peterbell bridge rather
  // than the Foleyet station), then the river's usual one.
  const route = river.routes.find((r) => r.id === meta.routeId);
  const trains = (river.accessOptions?.putIns || []).filter((o) => o.train);
  const isTrain = (q: { text?: string; lat?: number; lng?: number }) => trains.some((o) => o.place.text === q.text || o.name === q.text
    || (q.lat != null && q.lng != null && Math.abs(o.place.lat - q.lat) < 0.01 && Math.abs(o.place.lng - q.lng) < 0.01));
  const ownPi = setup.putIn && hasCoords(setup.putIn) && !isTrain(setup.putIn) ? setup.putIn : undefined;
  const pi = ownPi || route?.putInPlace || river.accessPoints.putIn;
  const to = (setup.takeOut && hasCoords(setup.takeOut) ? setup.takeOut : undefined) || route?.takeOutPlace || river.accessPoints.takeOut;
  const crew = people as { id: string; name: string; epi?: string; medical?: string; medsReminder?: boolean }[];
  // Notes on the plan (v0.106), and medical details behind a button so they aren't on screen while browsing.
  const { info, set } = useTripInfo();
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [medOpen, setMedOpen] = useState(false);
  const med = crew.filter((p) => p.epi || p.medical);
  return (
    <div className="tripemergency">
      <h4>This trip's emergency plan</h4>
      <p className="muted small">The satellite messenger, home contact and check-in time are in the Safety on the river card on this page.</p>
      <dl className="info-dl">
        {hasCoords(pi) && <><dt>Put-in GPS</dt><dd>{pi.text && <>{pi.text}: </>}<a href={placeUrl(pi)} target="_blank" rel="noreferrer">{pi.lat?.toFixed(5)}, {pi.lng?.toFixed(5)}</a></dd></>}
        {hasCoords(to) && <><dt>Take-out GPS</dt><dd>{to.text && <>{to.text}: </>}<a href={placeUrl(to)} target="_blank" rel="noreferrer">{to.lat?.toFixed(5)}, {to.lng?.toFixed(5)}</a></dd></>}
        {med.length > 0 && <><dt>Medical</dt><dd><button className="text-btn small" onClick={() => setMedOpen(true)}>Show medical information ({med.length} {med.length === 1 ? 'person' : 'people'})</button></dd></>}
        {crew.some((p) => p.medsReminder) && <><dt>Daily medication</dt><dd>{crew.filter((p) => p.medsReminder).map((p) => p.name).join(', ')}</dd></>}
      </dl>
      <div className="plan-notes">
        {info.emergencyNotes?.trim() ? (
          <>
            <div className="plan-notes-head"><strong>Notes</strong><button className="icon-btn sm" aria-label="Edit the emergency plan notes" title="Edit" onClick={() => { setNotesDraft(info.emergencyNotes || ''); setNotesOpen(true); }}><EditIcon /></button></div>
            <RichText text={info.emergencyNotes} />
          </>
        ) : <button className="tonal small" onClick={() => { setNotesDraft(''); setNotesOpen(true); }}>+ Add a note</button>}
      </div>
      <Dialog open={notesOpen} onClose={() => setNotesOpen(false)} title="Emergency plan notes" supporting="Anything else the crew should know if something goes wrong: meeting points, who calls whom, signals."
        footer={<>
          <button className="text-btn" onClick={() => setNotesOpen(false)}>Cancel</button>
          <button className="filled" onClick={() => { set({ emergencyNotes: notesDraft.trim() }); setNotesOpen(false); }}>Save</button>
        </>}>
        <label className="field"><span className="field-label">Notes</span><textarea rows={6} autoFocus value={notesDraft} onChange={(e) => setNotesDraft(e.target.value)} /></label>
      </Dialog>
      <Dialog open={medOpen} onClose={() => setMedOpen(false)} title="Medical information" supporting="Private to this trip's crew. Please don't share it further.">
        <dl className="info-dl">
          {crew.filter((p) => p.epi).map((p) => <Fragment key={'e' + p.id}><dt>Epi-pen: {p.name}</dt><dd>Allergy: {p.epi}. The Epi-Pen is in the first aid gear.</dd></Fragment>)}
          {crew.filter((p) => p.medical).map((p) => <Fragment key={'m' + p.id}><dt>Medical: {p.name}</dt><dd>{p.medical}</dd></Fragment>)}
        </dl>
      </Dialog>
    </div>
  );
}

/** Trip notes (v0.204.8): anything else about the trip, across the bottom of About the trip. */
function TripNotesPart() {
  const { info, set } = useTripInfo();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const notes = info.tripNotes?.trim() || '';
  const edit = () => { setDraft(info.tripNotes || ''); setOpen(true); };
  return (
    <div className="tripnotes" id="info-notes">
      <div className="info-head">
        <h3 className="dates-h">Trip notes</h3>
        {notes && <button className="icon-btn edit-ic" aria-label="Edit the trip notes" title="Edit" onClick={edit}><EditIcon /></button>}
      </div>
      {notes ? <RichText text={notes} /> : <button className="tonal" onClick={edit}>Add trip notes</button>}
      <Dialog open={open} onClose={() => setOpen(false)} title="Trip notes" wide
        footer={<>
          <button className="text-btn" onClick={() => setOpen(false)}>Cancel</button>
          <button className="filled" onClick={() => { set({ tripNotes: draft.trim() }); setOpen(false); }}>Save</button>
        </>}>
        <label className="field"><span className="field-label">Notes</span><textarea rows={8} autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
        <p className="muted small">Everyone on the trip can see these. Start a line with "-" for a bulleted list.</p>
      </Dialog>
    </div>
  );
}

const isoAdd = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const longDate = (iso?: string) => iso ? new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '';

/**
 * Trip dates (v0.29): the first and last day on the water, plus travel days, in one place.
 * Everything that works from the dates (route planner, menu days, timelines, calendar) follows.
 */
/**
 * Flatwater or whitewater (v0.127): leaders can change it here after the trip is made. Flatwater
 * leaves the whitewater gear, skills review, water level card and rapid tools off.
 */
function TripKindRow() {
  const { meta, store } = useTripCtx();
  const leader = useIsLeader();
  const flat = isFlat(meta);
  // v0.137: only leaders (admins) change it, and only after confirming.
  const [ask, setAsk] = useState<'Whitewater' | 'Flat Water' | null>(null);
  return (
    <div className="tripkind">
      <Dialog open={!!ask} onClose={() => setAsk(null)} title={ask === 'Flat Water' ? 'Make this a flatwater trip?' : 'Make this a whitewater trip?'}
        actionLabel={ask === 'Flat Water' ? 'Yes, flatwater' : 'Yes, whitewater'} action={() => { if (ask) store.patch('meta', 'trip', { paddling: ask }); setAsk(null); }}>
        <p>{ask === 'Flat Water'
          ? 'Whitewater gear, the whitewater skills review, the water level card and the rapid tools will be left off for everyone on the trip. Anything already entered is kept, and comes back if you switch back.'
          : 'Whitewater gear, the whitewater skills review, the water level card and the rapid tools will show for everyone on the trip.'}</p>
      </Dialog>
      <span className="field-label">Kind of trip</span>
      {leader ? (
        <div className="chips" role="radiogroup" aria-label="Kind of trip">
          {(['Whitewater', 'Flat Water'] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={(flat ? 'Flat Water' : 'Whitewater') === k} className={'chip' + ((flat ? 'Flat Water' : 'Whitewater') === k ? ' on' : '')}
              onClick={() => { if ((flat ? 'Flat Water' : 'Whitewater') !== k) setAsk(k); }}>{k === 'Flat Water' ? 'Flatwater' : 'Whitewater'}</button>
          ))}
        </div>
      ) : <span>{flat ? 'Flatwater' : 'Whitewater'}</span>}
    </div>
  );
}

function TripDatesPart() {
  const { meta, store, river } = useTripCtx();
  const [open, setOpen] = useState(false);
  const set = (p: Partial<typeof meta>) => store.patch('meta', 'trip', p);
  const start = meta.startDate || '';
  const end = start ? isoAdd(start, Math.max(1, meta.days || 1) - 1) : '';
  const setRange = (s: string, e: string) => {
    if (!s) return set({ startDate: '' });
    const days = e && e >= s ? Math.round((new Date(e + 'T12:00:00').getTime() - new Date(s + 'T12:00:00').getTime()) / 86400000) + 1 : meta.days || 1;
    set({ startDate: s, days: Math.min(30, Math.max(1, days)) });
  };
  const cal = tripCalendar(meta);
  return (
    <div className="dates-part" id="info-dates">
      <div className="info-head">
        <h3 className="dates-h">Trip dates</h3>
        <button className="icon-btn edit-ic" aria-label="Edit the trip dates" title="Edit" onClick={() => setOpen(true)}><EditIcon /></button>
      </div>
      {start && (() => {
        const water = meta.days || 1, travel = (meta.travelBefore || 0) + (meta.travelAfter || 0);
        return (
          <ul className="daytotals" aria-label="Trip length">
            <li><strong>{water + travel}</strong><span>days in all</span></li>
            <li><strong>{water}</strong><span>on the water</span></li>
            <li><strong>{travel}</strong><span>travelling</span></li>
          </ul>
        );
      })()}
      {start ? (
        <dl className="info-dl">
          <dt>On the water</dt><dd>{longDate(start)}{(meta.days || 1) > 1 ? ` to ${longDate(end)}` : ''} ({meta.days || 1} day{(meta.days || 1) === 1 ? '' : 's'})</dd>
          {(meta.travelBefore || meta.travelAfter) ? <><dt>Travel</dt><dd>{meta.travelBefore || 0} day{meta.travelBefore === 1 ? '' : 's'} before, {meta.travelAfter || 0} after</dd></> : null}
          <dt>Whole trip</dt><dd>{calendarRange(cal)}</dd>
        </dl>
      ) : (
        <div className="info-empty">
          <p className="muted">Set the dates and the route planner, menu, timelines and calendar fill in from them.</p>
          <button className="tonal" onClick={() => setOpen(true)}>Set the trip dates</button>
        </div>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title="Trip dates" supporting="The days on the water, plus any days spent driving there and back." wide>
        <div className="mealform">
          <div className="grid2">
            <label className="field"><span className="field-label">First day on the water</span><input type="date" value={start} onChange={(e) => setRange(e.target.value, end && end >= e.target.value ? end : e.target.value)} /></label>
            <label className="field"><span className="field-label">Last day on the water</span><input type="date" value={end} min={start || undefined} disabled={!start} onChange={(e) => setRange(start, e.target.value)} /></label>
          </div>
          <div className="grid2">
            <label className="field"><span className="field-label">Travel days before</span><input type="number" min={0} max={7} value={meta.travelBefore ?? 0} onChange={(e) => set({ travelBefore: Math.max(0, Math.min(7, +e.target.value)) })} /></label>
            <label className="field"><span className="field-label">Travel days after</span><input type="number" min={0} max={7} value={meta.travelAfter ?? 0} onChange={(e) => set({ travelAfter: Math.max(0, Math.min(7, +e.target.value)) })} /></label>
          </div>
          {river.routes.length > 1 && (
            <label className="field"><span className="field-label">Route</span>
              <select value={meta.routeId} onChange={(e) => set({ routeId: e.target.value })}>{river.routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
            </label>
          )}
          {start && <><p className="field-label">Trip calendar</p><CalendarList days={cal} /></>}
        </div>
      </Dialog>
    </div>
  );
}
