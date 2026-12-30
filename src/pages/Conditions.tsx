import { Linkify } from '../components/ui';
import { fmtSpeed } from '../lib/units';
import { useEffect, useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { ago, clock, useLive } from '../lib/live';
import { Loader } from '../components/ui';

type Reading = { time: string; level?: number; flow?: number };
export type Day = { date: string; max: number; min: number; rain: number; pop: number; wind: number; code: number; sunrise?: string; sunset?: string; hours?: Hour[] };

export const WMO: Record<number, string> = {
  0: '☀ Clear', 1: '🌤 Mostly clear', 2: '⛅ Partly cloudy', 3: '☁ Overcast', 45: '🌫 Fog', 48: '🌫 Fog',
  51: '🌦 Drizzle', 53: '🌦 Drizzle', 55: '🌦 Drizzle', 61: '🌧 Rain', 63: '🌧 Rain', 65: '🌧 Heavy rain',
  71: '🌨 Snow', 73: '🌨 Snow', 75: '🌨 Heavy snow', 80: '🌦 Showers', 81: '🌧 Showers', 82: '⛈ Heavy showers',
  95: '⛈ Thunderstorm', 96: '⛈ Thunderstorm', 99: '⛈ Thunderstorm',
};

/** Real-time hydrometric data from Environment and Climate Change Canada (no key needed). */
export async function fetchGauge(station: string): Promise<{ latest: Reading | null; daily: Reading[] }> {
  if (!station) return { latest: null, daily: [] }; // destination without a live Water Office gauge
  const base = 'https://api.weather.gc.ca/collections';
  const [rt, dm] = await Promise.all([
    fetch(`${base}/hydrometric-realtime/items?f=json&STATION_NUMBER=${station}&sortby=-DATETIME&limit=1`).then((r) => r.json()),
    fetch(`${base}/hydrometric-daily-mean/items?f=json&STATION_NUMBER=${station}&sortby=-DATE&limit=14`).then((r) => r.json()),
  ]);
  const f = rt.features?.[0]?.properties;
  return {
    latest: f ? { time: f.DATETIME, level: f.LEVEL, flow: f.DISCHARGE } : null,
    daily: (dm.features || []).map((x: any) => ({ time: x.properties.DATE, level: x.properties.LEVEL, flow: x.properties.DISCHARGE })),
  };
}

export type Hour = { t: string; temp: number; pop: number; rain: number; wind: number; gust?: number; code: number };

/** 10-day forecast from Open-Meteo: daily summary with sunrise and sunset, plus every hour of each day. */
export async function fetchWeather([lat, lng]: [number, number]): Promise<Day[]> {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset&hourly=temperature_2m,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,weather_code&timezone=America%2FToronto&forecast_days=16`;
  const j = await (await fetch(u)).json();
  if (j.error || !j.daily) throw new Error(j.reason || 'Forecast unavailable');
  const d = j.daily;
  const h = j.hourly || { time: [] };
  const hours: Hour[] = h.time.map((t: string, i: number) => ({ t, temp: h.temperature_2m[i], pop: h.precipitation_probability?.[i] ?? 0, rain: h.precipitation?.[i] ?? 0, wind: h.wind_speed_10m?.[i] ?? 0, gust: h.wind_gusts_10m?.[i], code: h.weather_code?.[i] ?? 0 }));
  return d.time.map((t: string, i: number) => ({
    date: t, max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], rain: d.precipitation_sum[i], pop: d.precipitation_probability_max[i], wind: d.wind_speed_10m_max[i], code: d.weather_code[i],
    sunrise: d.sunrise?.[i], sunset: d.sunset?.[i], hours: hours.filter((x) => x.t.startsWith(t)),
  }));
}

/** Daylight between sunrise and sunset, e.g. "14 h 52 min". */
export function daylight(d: Day) {
  if (!d.sunrise || !d.sunset) return '';
  const m = Math.round((new Date(d.sunset).getTime() - new Date(d.sunrise).getTime()) / 60000);
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** One row per hour: time, sky, temperature, chance of rain and wind. */
export function HourlyTable({ day, fromNow }: { day: Day; fromNow?: boolean }) {
  const now = new Date();
  const nowKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T${String(now.getHours()).padStart(2, '0')}`;
  const hours = (day.hours || []).filter((h) => !fromNow || h.t.slice(0, 13) >= nowKey).slice(0, fromNow ? 24 : 24);
  if (!hours.length) return <p className="muted small">{day.hours ? 'No more hours left today.' : 'Hourly detail loads next time there is a connection.'}</p>;
  return (
    <div className="hourly">
      {hours.map((h) => (
        <div key={h.t} className={'hr' + (h.t.slice(0, 13) === nowKey ? ' now' : '') + (day.sunrise && day.sunset && (h.t.slice(11, 13) < day.sunrise.slice(11, 13) || h.t.slice(11) > day.sunset.slice(11)) ? ' dark' : '')}>
          <strong>{clock(h.t).replace(':00', '')}</strong>
          <span title={WMO[h.code]}>{WMO[h.code]?.split(' ')[0] || ''}</span>
          <span>{Math.round(h.temp)}°</span>
          <span className="muted">💧{h.pop}%</span>
          <span className="muted">🌬{Math.round(h.wind)}{h.gust && h.gust > h.wind + 10 ? `-${Math.round(h.gust)}` : ''}</span>
        </div>
      ))}
    </div>
  );
}

export default function Conditions() {
  const { river, store, me, nameOf, meta } = useTripCtx();
  const [gauge, setGauge] = useState<Awaited<ReturnType<typeof fetchGauge>> | null>(null);
  const [gErr, setGErr] = useState('');
  const wxLive = useLive<Day[]>('wx:' + river.id, () => fetchWeather(river.weatherPoint), [river.id]);
  const wx = wxLive.data;
  const wErr = wx ? '' : wxLive.error;
  const [open, setOpen] = useState<string>('');
  const [manual, setManual] = useState({ flow: '', level: '', note: '' });

  const load = () => {
    setGErr('');
    fetchGauge(river.gauge.stationId).then(setGauge).catch((e) => setGErr(String(e.message || e)));
  };
  useEffect(load, [river]);
  const refresh = () => { load(); wxLive.reload(); };

  const flow = gauge?.latest?.flow;
  const band = flow != null ? river.gauge.guidance.find((g) => (g.minCms == null || flow >= g.minCms) && (g.maxCms == null || flow < g.maxCms)) : undefined;
  const logs = store.list<{ flow?: number; level?: number; note: string; by: string; at: string }>('levelLog').sort((a, b) => b.at.localeCompare(a.at));
  const tripDays = new Set(Array.from({ length: meta.days }, (_, i) => { if (!meta.startDate) return ''; const d = new Date(meta.startDate + 'T12:00:00'); d.setDate(d.getDate() + i); return d.toISOString().slice(0, 10); }));

  return (
    <div className="stack">
      <section className="card">
        <div className="row spread">
          <h2>Water level</h2>
          <button className="small" onClick={refresh}>Refresh</button>
        </div>
        {!river.gauge.stationId ? <p className="muted">There is no Water Office gauge for this route. You can still log what you see below.</p> : <p className="muted">
          Gauge {river.gauge.stationId}: {river.gauge.name}.{' '}
          <a href={river.gauge.url} target="_blank" rel="noreferrer">Open on Water Office</a>
        </p>}
        {gErr && <p className="warn">Couldn't load live gauge data ({gErr}). Use the Water Office link above, or log a reading below.</p>}
        {!gauge && !gErr && river.gauge.stationId && <Loader label="Loading the water level" />}
        {gauge?.latest && (
          <div className="bigstat">
            <div>
              <span className="num">{flow?.toFixed(1) ?? '—'}</span> <span>cms flow</span>
            </div>
            <div>
              <span className="num">{gauge.latest.level?.toFixed(2) ?? '—'}</span> <span>m level</span>
            </div>
            <div className="muted">as of {new Date(gauge.latest.time).toLocaleString()}</div>
          </div>
        )}
        {band && (
          <p className={'band band-' + band.label.split(' ')[0].toLowerCase()}>
            <strong>{band.label}.</strong> {band.note}
          </p>
        )}
        <h3>What the numbers mean</h3>
        <ul>
          {river.gauge.guidance.map((g) => (
            <li key={g.label}><strong>{g.label}</strong>: {g.note}</li>
          ))}
        </ul>
        <p className="muted small">Guidance from the Wilderness Canoe Association via the Split Rock route page.</p>
        {gauge?.daily && gauge.daily.length > 0 && (
          <>
            <h3>Last two weeks (daily mean)</h3>
            <table className="tbl">
              <thead><tr><th>Date</th><th>Flow (cms)</th><th>Level (m)</th></tr></thead>
              <tbody>
                {gauge.daily.map((d) => (
                  <tr key={d.time}><td>{d.time}</td><td>{d.flow?.toFixed(1) ?? '—'}</td><td>{d.level?.toFixed(2) ?? '—'}</td></tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      <section className="card">
        <h2>Readings logged by the group</h2>
        <p className="muted">For gauge checks made on the trip, or observations at a rapid. These go into the trip report.</p>
        <div className="row wrap">
          <input className="short" placeholder="Flow cms" value={manual.flow} onChange={(e) => setManual({ ...manual, flow: e.target.value })} />
          <input className="short" placeholder="Level m" value={manual.level} onChange={(e) => setManual({ ...manual, level: e.target.value })} />
          <input placeholder="Note (e.g. 'Rollway very boney')" value={manual.note} onChange={(e) => setManual({ ...manual, note: e.target.value })} />
          <button
            onClick={() => {
              store.add('levelLog', { flow: manual.flow ? +manual.flow : flow, level: manual.level ? +manual.level : gauge?.latest?.level, note: manual.note, by: me, at: new Date().toISOString() });
              setManual({ flow: '', level: '', note: '' });
            }}
          >
            Log {manual.flow || manual.level ? 'reading' : 'current gauge'}
          </button>
        </div>
        <ul className="comments">
          {logs.map((l) => (
            <li key={l.id}>
              <strong>{l.flow != null ? `${l.flow} cms` : ''} {l.level != null ? `${l.level} m` : ''}</strong> <Linkify text={l.note} /> <span className="muted">{nameOf(l.by)} {'·'} {new Date(l.at).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>Weather</h2>
        <p className="muted">
          10-day forecast for the middle of the route (Open-Meteo), with sunrise, sunset and the hour-by-hour forecast. Tap a day for its hours.{' '}
          <a href={`https://weather.gc.ca/en/location/index.html?coords=${river.weatherPoint[0]},${river.weatherPoint[1]}`} target="_blank" rel="noreferrer">Environment Canada forecast</a>
        </p>
        {wxLive.stale && wxLive.at && <p className="muted small">Saved on this device {ago(wxLive.at)}{wxLive.error ? ' (no connection right now)' : ''}.</p>}
        {wErr && <p className="warn">Couldn't load the forecast ({wErr}).</p>}
        {wx && (
          <div className="wx">
            {wx.map((d) => (
              <button type="button" key={d.date} className={'wxday' + (tripDays.has(d.date) ? ' trip' : '') + (open === d.date ? ' open' : '')} onClick={() => setOpen(open === d.date ? '' : d.date)}>
                <strong>{new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}</strong>
                <div>{WMO[d.code] || ''}</div>
                <div>{Math.round(d.max)}{'°'} / {Math.round(d.min)}{'°'}</div>
                <div className="muted">{'💧'} {d.rain.toFixed(0)} mm {'·'} {d.pop}%</div>
                <div className="muted">{'🌬'} {fmtSpeed(d.wind)}</div>
                {d.sunrise && <div className="muted sun">🌅 {clock(d.sunrise)}<br />🌇 {clock(d.sunset)}</div>}
              </button>
            ))}
          </div>
        )}
        {wx && open && (() => {
          const d = wx.find((x) => x.date === open);
          return d ? (
            <div className="hourbox">
              <h3>{new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
              {d.sunrise && <p className="small">🌅 Sunrise {clock(d.sunrise)} · 🌇 Sunset {clock(d.sunset)} · {daylight(d)} of daylight</p>}
              <HourlyTable day={d} />
            </div>
          ) : null;
        })()}
        {meta.startDate && <p className="muted small">Highlighted days are trip days.</p>}
        {!me && <p className="muted small">Pick your name at the top to credit your logged readings. {nameOf(me)}</p>}
      </section>
    </div>
  );
}
