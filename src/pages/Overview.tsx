import { useItin } from '../lib/useItin';
import { Field } from '../components/itin';
import { Fragment } from 'react';
import { hasCoords, placeUrl } from '../lib/places';
import type { Setup } from '../lib/itinerary';
import { go } from '../lib/useHash';
import { useState } from 'react';
import { InfoList, PersonSelect } from '../components/ui';
import { detailsLabel, useTripCtx } from '../lib/trip';
import { tripCalendar, calendarRange } from '../lib/calendar';
import { fetchGauge } from './Conditions';
import { useLive } from '../lib/live';
import { WaterHistory } from '../components/WaterHistory';
import { RouteStats } from './PlanTrip';
import { destinationById } from '../data/destinations';
import { LOCAL_EMERGENCY, LOCAL_GUIDES, LOCAL_OUTFITTERS, mapsFor, withRegion, type MapItem } from '../data/localResources';
import { uid } from '../lib/store';
import { safeUrl } from '../lib/safe';
import { Comments } from '../components/Comments';

const TABS = ['River Details', 'Water Level', 'Fees & Permits', 'Outfitters & Shuttles', 'Maps & Guides', 'Safety & Emergency'] as const;
type Tab = (typeof TABS)[number];

/** Trip Details › River: the trip at a glance, then About the river in tabs. */
export default function Overview() {
  const { river, route, meta } = useTripCtx();
  const [tab, setTab] = useState<Tab>('River Details');
  const cal = tripCalendar(meta);
  const dates = calendarRange(cal);
  const putIn = river.accessOptions.putIns.find((x) => x.id === meta.putInId)?.name || route.putIn;
  const takeOut = river.accessOptions.takeOuts.find((x) => x.id === meta.takeOutId)?.name || route.takeOut;
  const dest = destinationById(river.id);
  const province = (dest?.province === 'QC' ? 'QC' : 'ON') as 'ON' | 'QC';
  const riverDays = cal.filter((d) => d.kind === 'river').length;
  return (
    <div className="stack">
      <section className="card tripglance">
        <h2>{meta.name}</h2>
        <dl className="facts">
          <dt>Dates</dt><dd>{dates || 'Not set yet'}{riverDays ? ` · ${riverDays} day${riverDays === 1 ? '' : 's'} on the water` : ''}</dd>
          <dt>Put-in</dt><dd>{putIn || '—'}</dd>
          <dt>Take-out</dt><dd>{takeOut || '—'}</dd>
          {meta.tripType && <><dt>Trip</dt><dd>{meta.paddling || 'Whitewater'} · {meta.tripType}</dd></>}
          {route.shuttle && <><dt>Shuttle</dt><dd>{route.shuttle}</dd></>}
        </dl>
        {meta.putInId && meta.takeOutId ? <RouteStats riverId={river.id} putInId={meta.putInId} takeOutId={meta.takeOutId} /> : route.paddleKm ? <p className="small">About {route.paddleKm} km of paddling.</p> : null}
      </section>

      <section className="card">
        <h2>About {/^the /i.test(river.name) ? river.name : `the ${river.name}`}</h2>
        <div className="pilltabs" role="tablist">
          {TABS.map((t) => <button key={t} role="tab" className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>{t === 'River Details' ? detailsLabel(meta, river) : t}</button>)}
        </div>
        {tab === 'River Details' && (
          <>
            <p className="muted">{river.region}</p>
            <p>{river.summary}</p>
            <h3>{route.name}</h3>
            <p>{route.summary}</p>
            {dest?.hazards?.length ? <><h4>Hazards</h4><ul className="info">{dest.hazards.map((h) => <li key={h}>{h}</li>)}</ul></> : null}
            {/splitrockoutdoors/.test(river.routeUrl) && <p><a href={river.routeUrl} target="_blank" rel="noreferrer">Split Rock route page</a></p>}
          </>
        )}
        {tab === 'Water Level' && <WaterLevel start={cal.find((d) => d.kind === 'river')?.iso} end={[...cal].reverse().find((d) => d.kind === 'river')?.iso} />}
        {tab === 'Fees & Permits' && (
          <>
            {river.fees.length ? <InfoList items={river.fees} /> : <p className="muted small">No fees or permits listed for this destination yet.</p>}
            <h3>Access and parking</h3>
            {river.parking.length ? <InfoList items={river.parking} /> : <InfoList items={river.parkingRules.map((r) => ({ name: r.place, detail: `${r.paid ? 'Paid. ' : ''}${r.rule}` }))} />}
          </>
        )}
        {tab === 'Outfitters & Shuttles' && (
          <>
            <InfoList items={withRegion(river.id, [...river.outfitters, ...(dest?.resources?.shuttles || []), ...river.rentals], LOCAL_OUTFITTERS)} />
            <p className="muted small">Outfitters, rentals, shuttles and paddling stores within about 50 to 100 km. Items tagged "check" come from public listings: confirm services before you book.</p>
          </>
        )}
        {tab === 'Maps & Guides' && <MapsAndGuides />}
        {tab === 'Safety & Emergency' && (
          <>
            <InfoList items={[...river.emergency.filter((e) => !/911|satellite/i.test(`${e.name} ${e.detail || ''}`) && !river.emergencyServices.some((x) => x.name === e.name)), ...(river.emergencyServices.filter((e) => !/^911$/.test(e.phone.trim()) && !/forest fire|SOPFEU|non-emergency|JRCC|811|Sûreté/i.test(e.name)).map((e) => ({ name: e.name, phone: e.phone, detail: e.detail }))), ...LOCAL_EMERGENCY[province]]} />
            <p className="muted small">{river.sarRegion}</p>
            <TripEmergencyPlan />
          </>
        )}
        <Comments thread="river" label="River details" />
      </section>
    </div>
  );
}

/** The trip's own emergency plan (v0.16, moved here from the Trip Itinerary): GPS points, satellite messenger, home contact, overdue time, and crew medical alerts. */
function TripEmergencyPlan() {
  const { river, people } = useTripCtx();
  const { setup, setSetup } = useItin();
  const pi = setup.putIn && hasCoords(setup.putIn) ? setup.putIn : river.accessPoints.putIn;
  const to = setup.takeOut && hasCoords(setup.takeOut) ? setup.takeOut : river.accessPoints.takeOut;
  const crew = people as { id: string; name: string; epi?: string; medical?: string; medsReminder?: boolean }[];
  return (
    <div className="tripemergency">
      <h3>This trip's emergency plan</h3>
      <dl className="facts">
        <dt>Put-in GPS</dt><dd><a href={placeUrl(pi)} target="_blank" rel="noreferrer">{pi.lat?.toFixed(5)}, {pi.lng?.toFixed(5)}</a></dd>
        <dt>Take-out GPS</dt><dd><a href={placeUrl(to)} target="_blank" rel="noreferrer">{to.lat?.toFixed(5)}, {to.lng?.toFixed(5)}</a></dd>
        <dt>Satellite messenger</dt><dd className="editdd"><span>Carried by</span> <PersonSelect value={setup.satDevice} people={people} placeholder="Choose who carries it" onChange={(satDevice) => setSetup({ satDevice })} /></dd>
        <dt>Home contact</dt><dd className="editdd"><Field value={setup.homeContact} placeholder="Name and phone of someone at home" onSave={(homeContact) => setSetup({ homeContact })} /></dd>
        <dt>Call for help if no word by</dt><dd className="editdd"><Field type="datetime-local" value={setup.overdue} onSave={(overdue) => setSetup({ overdue })} /></dd>
        {crew.filter((p) => p.epi).map((p) => <Fragment key={'e' + p.id}><dt>Epi-pen: {p.name}</dt><dd>Allergy: {p.epi}. The Epi-Pen is in the first aid gear.</dd></Fragment>)}
        {crew.filter((p) => p.medical).map((p) => <Fragment key={'m' + p.id}><dt>Medical: {p.name}</dt><dd>{p.medical}</dd></Fragment>)}
        {crew.some((p) => p.medsReminder) && <><dt>Daily medication</dt><dd>{crew.filter((p) => p.medsReminder).map((p) => p.name).join(', ')}</dd></>}
      </dl>
    </div>
  );
}

function WaterLevel({ start, end }: { start?: string; end?: string }) {
  const { river } = useTripCtx();
  const st = river.gauge.stationId;
  const { data: g } = useLive(`gauge:${st}`, () => fetchGauge(st), [st]);
  const flow = g?.latest?.flow;
  const band = flow != null ? river.gauge.guidance.find((b) => (b.minCms == null || flow >= b.minCms) && (b.maxCms == null || flow < b.maxCms)) : undefined;
  return (
    <>
      <h3>Current level</h3>
      {!st ? <p className="muted small">{river.gauge.name}. {river.gauge.url && <a href={river.gauge.url} target="_blank" rel="noreferrer">Check the level here</a>}</p> : (
        <>
          {g?.latest ? <p><strong>{flow != null ? `${flow.toFixed(1)} m³/s` : '—'}</strong>{g.latest.level != null ? ` · ${g.latest.level.toFixed(2)} m` : ''} <span className="muted small">as of {new Date(g.latest.time).toLocaleString()}</span>{band && <> · <span className="pill">{band.label}</span></>}</p> : <p className="muted small">Loading the live reading…</p>}
          <p className="small">Gauge {st}: {river.gauge.name}. <a href={river.gauge.url} target="_blank" rel="noreferrer">Open on Water Office</a></p>
        </>
      )}
      <h3>Historical levels for your trip dates</h3>
      <WaterHistory station={st} start={start} end={end} url={river.gauge.url} bands={river.gauge.guidance} />
    </>
  );
}

/** Maps (real maps only, print or online, with prices) beside the guides, Split Rock's route page first. */
function MapsAndGuides() {
  const { river, riverStore } = useTripCtx();
  const added = riverStore.list<MapItem & { id: string; by?: string }>('mapItem');
  const maps: (MapItem & { id?: string })[] = [...mapsFor(river.id, river.maps), ...added];
  const sr = /splitrockoutdoors/.test(river.routeUrl);
  const guides = withRegion(river.id, river.guides.filter((g) => !/handbook/i.test(g.name) && !/splitrockoutdoors/.test(g.url || '')), LOCAL_GUIDES);
  const [adding, setAdding] = useState(false);
  const drop = (id: string) => riverStore.remove('mapItem', id);
  return (
    <div className="twocol">
      <div>
        <h3>Maps</h3>
        <ul className="info">
          {maps.map((m) => (
            <li key={m.name}>
              {safeUrl(m.url) ? <a href={safeUrl(m.url)} target="_blank" rel="noreferrer">{m.name}</a> : <strong>{m.name}</strong>}
              {' '}<span className="tag">{m.kind}</span>{m.price && <span className="tag ok">{m.price}</span>}
              {m.id && <button className="ghost small" title="Take this map off the list" onClick={() => drop(m.id!)}>✕</button>}
              {m.detail && <div className="muted small">{m.detail}</div>}
            </li>
          ))}
        </ul>
        {adding ? <AddMap onDone={() => setAdding(false)} /> : <button className="small" onClick={() => setAdding(true)}>+ Add a Map</button>}
      </div>
      <div>
        <h3>Guides</h3>
        <ul className="info">
          {sr ? <li><a href={river.routeUrl} target="_blank" rel="noreferrer"><strong>Split Rock route page: {river.name}</strong></a></li> : <li className="muted small">No Split Rock route page for this destination yet.</li>}
        </ul>
        <InfoList items={guides} />
      </div>
    </div>
  );
}

/** Add a map: search online and paste the link, or enter it by hand (title, cost, link). */
function AddMap({ onDone }: { onDone: () => void }) {
  const { river, riverStore, me } = useTripCtx();
  const [how, setHow] = useState<'' | 'search' | 'manual'>('');
  const [m, setM] = useState<{ name: string; price: string; url: string; kind: MapItem['kind'] }>({ name: '', price: '', url: '', kind: 'print' });
  const save = () => {
    if (!m.name.trim()) return;
    const id = uid();
    const p = m.price.trim();
    riverStore.put('mapItem', id, { id, name: m.name.trim(), price: p ? (/^\$|free/i.test(p) ? p : `$${p}`) : undefined, url: m.url.trim() || undefined, kind: m.kind, by: me, unverified: true });
    onDone();
  };
  return (
    <div className="addmap card">
      {!how && (
        <>
          <p className="small"><strong>Add a map for {river.name}</strong>. How do you want to add it?</p>
          <div className="row wrap">
            <button className="small" onClick={() => { setHow('search'); window.open(`https://www.google.com/search?q=${encodeURIComponent(`${river.name} canoe map`)}`, '_blank'); }}>🔎 Search online and link it</button>
            <button className="small" onClick={() => setHow('manual')}>✏️ Enter it manually</button>
            <button className="ghost small" onClick={onDone}>Cancel</button>
          </div>
        </>
      )}
      {how && (
        <div className="form">
          {how === 'search' && <p className="muted small">A search opened in a new tab. Copy the map's page link and fill in the details here.</p>}
          <label className="small">Title <input value={m.name} placeholder="e.g. Madawaska River Guide" onChange={(e) => setM({ ...m, name: e.target.value })} /></label>
          <div className="row wrap">
            <label className="small">Cost <input className="short" value={m.price} placeholder="e.g. 19.95 or Free" onChange={(e) => setM({ ...m, price: e.target.value })} /></label>
            <label className="small">Type <select value={m.kind} onChange={(e) => setM({ ...m, kind: e.target.value as MapItem['kind'] })}><option value="print">print</option><option value="online">online</option><option value="print and online">print and online</option></select></label>
          </div>
          <label className="small">Link to the map, or the site to buy it <input value={m.url} placeholder="https://" onChange={(e) => setM({ ...m, url: e.target.value })} /></label>
          <div className="row wrap"><button className="primary small" disabled={!m.name.trim()} onClick={save}>Save map</button><button className="ghost small" onClick={onDone}>Cancel</button></div>
          <p className="muted small">Saved for every trip on this river.</p>
        </div>
      )}
    </div>
  );
}
