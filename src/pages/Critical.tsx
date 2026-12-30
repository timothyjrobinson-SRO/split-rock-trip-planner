import { useState } from 'react';
import { fmtSpeed } from '../lib/units';
import { CWFIS, FIRE_CLASSES, FIRE_COLORS, ago, clock, fetchFire, useLive, type Fire } from '../lib/live';
import { InfoList, Loader } from '../components/ui';
import { useOnline } from '../lib/store';
import { useTripCtx } from '../lib/trip';
import { WMO, fetchGauge, fetchWeather, type Day } from './Conditions';
import { More } from '../components/ui';

/**
 * Critical information: water level, weather and fire danger on one screen, reachable from
 * every page. The last good readings are kept on the device so they still show with no signal.
 */

export default function Critical() {
  const { river, route, store, me, nameOf } = useTripCtx();
  const online = useOnline();
  const gauge = useLive('gauge:' + river.gauge.stationId, () => fetchGauge(river.gauge.stationId), [river.id]);
  const wx = useLive<Day[]>('wx:' + river.id, () => fetchWeather(river.weatherPoint), [river.id]);
  const fire = useLive<Fire>('fire:' + river.id, () => fetchFire(river.weatherPoint), [river.id]);
  const [posted, setPosted] = useState({ rating: '', ban: false, note: '' });
  const fireLogs = store.list<{ rating: string; ban: boolean; note: string; by: string; at: string }>('fireLog').sort((a, b) => b.at.localeCompare(a.at));

  const flow = gauge.data?.latest?.flow;
  const band = flow != null ? river.gauge.guidance.find((g) => (g.minCms == null || flow >= g.minCms) && (g.maxCms == null || flow < g.maxCms)) : undefined;
  const today = wx.data?.[0];
  const next3 = wx.data?.slice(0, 3) || [];
  const fireIdx = fire.data?.label ? FIRE_CLASSES.indexOf(fire.data.label) : -1;
  const lats = route.line.map((p) => p[0]);
  const lngs = route.line.map((p) => p[1]);
  const box = route.line.length
    ? [Math.min(...lngs) - 0.25, Math.min(...lats) - 0.15, Math.max(...lngs) + 0.25, Math.max(...lats) + 0.15]
    : [river.weatherPoint[1] - 0.4, river.weatherPoint[0] - 0.2, river.weatherPoint[1] + 0.4, river.weatherPoint[0] + 0.2];
  const fireMap = `${CWFIS}?service=WMS&version=1.1.1&request=GetMap&layers=public:fdr_current&styles=&srs=EPSG:4326&bbox=${box.join(',')}&width=600&height=300&format=image/png&transparent=true`;

  return (
    <div className="stack critical">
      {!online && <div className="banner">No signal. Showing the last readings saved on this device.</div>}
      <div className="crit-grid">
        <section className="card crit">
          <h3>{'🌊'} Water level</h3>
          {gauge.data?.latest ? (
            <>
              <div className="bignum">{flow?.toFixed(1) ?? '—'} <small>cms</small></div>
              <div className="muted">{gauge.data.latest.level?.toFixed(2) ?? '—'} m on gauge {river.gauge.stationId}</div>
              {band && <div className={'pill band-' + band.label.split(' ')[0].toLowerCase()}>{band.label}</div>}
              {band && <p className="small">{band.note}</p>}
            </>
          ) : (
            <div className="muted">{!river.gauge.stationId ? 'No Water Office gauge for this route.' : gauge.error ? 'Live gauge unavailable.' : <Loader label="Loading the water level" />}</div>
          )}
          <p className="muted small">
            Reading from {gauge.data?.latest ? new Date(gauge.data.latest.time).toLocaleString() : '—'}{gauge.stale && gauge.at ? ` · saved ${ago(gauge.at)}` : ''}
            {river.gauge.url && <>{' · '}<a href={river.gauge.url} target="_blank" rel="noreferrer">Water Office</a></>}
          </p>
        </section>

        <section className="card crit">
          <h3>{'⛅'} Weather</h3>
          {today ? (
            <>
              <div className="bignum">{Math.round(today.max)}° <small>/ {Math.round(today.min)}°</small></div>
              <div>{WMO[today.code] || ''}</div>
              <div className="muted small">Rain {today.rain.toFixed(0)} mm ({today.pop}%) · wind up to {fmtSpeed(today.wind)}</div>
              {today.sunrise && <div className="small">🌅 Sunrise {clock(today.sunrise)} · 🌇 Sunset {clock(today.sunset)}</div>}
              {today.wind >= 30 && <div className="pill band-high">Windy: watch the big lakes</div>}
              {[95, 96, 99].includes(today.code) && <div className="pill band-high">Thunderstorms forecast</div>}
              <div className="mini3">
                {next3.slice(1).map((d) => (
                  <div key={d.date}>
                    <strong>{new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })}</strong> {WMO[d.code]?.split(' ')[0]} {Math.round(d.max)}°/{Math.round(d.min)}° · {d.pop}%
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="muted">{wx.error ? 'Forecast unavailable.' : <Loader label="Loading the forecast" />}</div>
          )}
          <p className="muted small">
            {wx.stale && wx.at ? `Saved ${ago(wx.at)} · ` : ''}
            <a href={`https://weather.gc.ca/en/location/index.html?coords=${river.weatherPoint[0]},${river.weatherPoint[1]}`} target="_blank" rel="noreferrer">Environment Canada forecast and alerts</a>
          </p>
        </section>

        <section className="card crit">
          <h3>{'🔥'} Fire danger</h3>
          {fire.data?.label ? (
            <>
              <div className="bignum" style={{ color: FIRE_COLORS[fireIdx] }}>{fire.data.label}</div>
              <div className="firebar">{FIRE_CLASSES.map((c, i) => <span key={c} style={{ background: FIRE_COLORS[i], opacity: i === fireIdx ? 1 : 0.25 }} title={c} />)}</div>
            </>
          ) : (
            <div className="muted">{fire.error ? 'Live fire rating unavailable here. Check the map and links below.' : <Loader label="Loading the fire rating" />}</div>
          )}
          {fireLogs[0] && (
            <p className={fireLogs[0].ban ? 'pill band-high' : 'small'}>
              {fireLogs[0].ban ? 'FIRE BAN reported' : `Posted rating: ${fireLogs[0].rating}`} by {nameOf(fireLogs[0].by) || 'someone'}, {ago(fireLogs[0].at)}
              {fireLogs[0].note ? `: ${fireLogs[0].note}` : ''}
            </p>
          )}
          <p className="muted small">
            {fire.stale && fire.at ? `Saved ${ago(fire.at)} · ` : ''}Source: Canadian Wildland Fire Information System. Always follow fire bans posted by Ontario Parks.
          </p>
        </section>
      </div>

      <section className="card">
        <h3>Fire danger map</h3>
        <div className="firemap">
          <img src={fireMap} alt="Fire danger rating around the route" onError={(e) => ((e.target as HTMLImageElement).alt = 'Fire danger map unavailable offline')} />
        </div>
        <div className="firelegend">{FIRE_CLASSES.map((c, i) => <span key={c}><i style={{ background: FIRE_COLORS[i] }} /> {c}</span>)}</div>
        <InfoList
          items={[
            { name: 'Ontario forest fires: restricted fire zones and burn bans', url: 'https://www.ontario.ca/page/forest-fires' },
            { name: 'Algonquin Park alerts (fire bans are posted here)', url: 'https://www.algonquinpark.on.ca/news/' },
            { name: 'CWFIS fire danger map (Canada)', url: 'https://cwfis.cfs.nrcan.gc.ca/maps/fm3' },
          ]}
        />
        <More label="Log the posted rating or a ban" hint="(saw a sign or heard from a ranger?)">
        <div className="row wrap">
          <select value={posted.rating} onChange={(e) => setPosted({ ...posted, rating: e.target.value })}>
            <option value="">Rating…</option>
            {FIRE_CLASSES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <label className="check"><input type="checkbox" checked={posted.ban} onChange={(e) => setPosted({ ...posted, ban: e.target.checked })} /> Fire ban in effect</label>
          <input placeholder="Note (e.g. 'stoves only')" value={posted.note} onChange={(e) => setPosted({ ...posted, note: e.target.value })} />
          <button disabled={!posted.rating && !posted.ban} onClick={() => { store.add('fireLog', { ...posted, by: me, at: new Date().toISOString() }); setPosted({ rating: '', ban: false, note: '' }); }}>Log</button>
        </div>
        </More>
      </section>

      <CrewMedical />

      <section className="card danger">
        <h3>{'🚨'} Emergency</h3>
        <InfoList items={river.emergency} />
      </section>

      <div className="row">
        <button onClick={() => { gauge.reload(); wx.reload(); fire.reload(); }}>Refresh all</button>
        <span className="muted small">Readings are saved on this device each time they load, so they still show with no signal.</span>
      </div>
    </div>
  );
}

/** Epi-pens, medical conditions and daily medications from the crew's profiles (trip-only). */
function CrewMedical() {
  const { people } = useTripCtx();
  const crew = people as { id: string; name: string; medical?: string; epi?: string; medsReminder?: boolean; medsPeer?: boolean }[];
  const rows = crew.filter((p) => p.epi || p.medical || p.medsReminder);
  if (!rows.length) return null;
  return (
    <section className="card danger">
      <h3>⛑ Crew medical</h3>
      <ul className="info">
        {rows.map((p) => (
          <li key={p.id}>
            <strong>{p.name}</strong>
            {p.epi && <div><span className="tag bad">Epi-pen</span> Allergy: {p.epi}. The Epi-Pen is listed in the first aid gear.</div>}
            {p.medical && <div>{p.medical}</div>}
            {p.medsReminder && <div className="muted small">Takes daily medication{p.medsPeer ? '; asked the crew to help remind them' : ''}.</div>}
          </li>
        ))}
      </ul>
      <p className="muted small">From paddlers' profiles. Shared only with this trip.</p>
    </section>
  );
}
