import { useState } from 'react';
import { fmtSpeed } from '../lib/units';
import { useTripCtx } from '../lib/trip';
import { FIRE_CLASSES, FIRE_COLORS, ago, clock, fetchFire, useLive, type Fire } from '../lib/live';
import { HourlyTable, WMO, daylight, fetchGauge, fetchWeather, type Day } from '../pages/Conditions';
import { go } from '../lib/useHash';
import { useOnline } from '../lib/store';

const KEY = 'srtp:dailyinfo';

/**
 * Daily information: a floating panel on every trip page with today's water level, weather
 * (hour by hour, sunrise and sunset) and fire rating. It can be hidden to a small button, and it
 * shows the last readings saved on this device when there is no cell service.
 */
export function DailyInfo() {
  const { river, tripId } = useTripCtx();
  const online = useOnline();
  const [open, setOpen] = useState(() => localStorage.getItem(KEY) === 'open');
  const [dayIdx, setDayIdx] = useState(0);
  const gauge = useLive('gauge:' + river.gauge.stationId, () => fetchGauge(river.gauge.stationId), [river.id]);
  const wx = useLive<Day[]>('wx:' + river.id, () => fetchWeather(river.weatherPoint), [river.id]);
  const fire = useLive<Fire>('fire:' + river.id, () => fetchFire(river.weatherPoint), [river.id]);
  const toggle = (v: boolean) => { setOpen(v); localStorage.setItem(KEY, v ? 'open' : 'closed'); };

  // Forecast days from today on (a saved forecast may start a few days back).
  const todayKey = new Date().toLocaleDateString('en-CA');
  const days = (wx.data || []).filter((d) => d.date >= todayKey);
  const day = days[Math.min(dayIdx, Math.max(0, days.length - 1))];
  const flow = gauge.data?.latest?.flow;
  const band = flow != null ? river.gauge.guidance.find((g) => (g.minCms == null || flow >= g.minCms) && (g.maxCms == null || flow < g.maxCms)) : undefined;
  const fireIdx = fire.data?.label ? FIRE_CLASSES.indexOf(fire.data.label) : -1;
  const oldest = [gauge, wx, fire].filter((x) => x.stale && x.at).map((x) => x.at!).sort()[0];

  if (!open)
    return (
      <button className="dailyfab" onClick={() => toggle(true)} title="Show Daily information: water level, weather and fire rating">
        <span>🌊 {flow != null ? `${flow.toFixed(0)} cms` : '—'}</span>
        <span>{day ? `${WMO[day.code]?.split(' ')[0] || ''} ${Math.round(day.max)}°` : '⛅'}</span>
        <span style={{ color: fireIdx >= 0 ? FIRE_COLORS[fireIdx] : undefined }}>🔥 {fire.data?.label || '—'}</span>
      </button>
    );

  return (
    <aside className="dailyinfo" aria-label="Daily information">
      <div className="row spread">
        <strong>Daily information</strong>
        <div className="row">
          <button className="small ghost" title="Refresh" onClick={() => { gauge.reload(); wx.reload(); fire.reload(); }}>↻</button>
          <button className="small ghost" onClick={() => toggle(false)} title="Hide">Hide ▾</button>
        </div>
      </div>
      {(!online || oldest) && <p className="muted small">{!online ? 'No signal. ' : ''}{oldest ? `Showing readings saved ${ago(oldest)}.` : ''}</p>}

      <div className="di-row">
        <span className="di-ic">🌊</span>
        <div>
          <strong>{!river.gauge.stationId ? 'No gauge for this route' : flow != null ? `${flow.toFixed(1)} cms` : 'No reading'}</strong>
          {gauge.data?.latest?.level != null && <span className="muted"> · {gauge.data.latest.level.toFixed(2)} m</span>}
          {band && <div className={'pill band-' + band.label.split(' ')[0].toLowerCase()}>{band.label}</div>}
          {river.gauge.stationId && <div className="muted small">Gauge {river.gauge.stationId}{gauge.data?.latest ? `, ${new Date(gauge.data.latest.time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}</div>}
        </div>
      </div>

      <div className="di-row">
        <span className="di-ic">🔥</span>
        <div>
          <strong style={{ color: fireIdx >= 0 ? FIRE_COLORS[fireIdx] : undefined }}>{fire.data?.label ? `${fire.data.label} fire danger` : 'Fire rating unavailable'}</strong>
          <div className="muted small">Follow any fire ban posted by Ontario Parks.</div>
        </div>
      </div>

      <div className="di-row">
        <span className="di-ic">⛅</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          {day ? (
            <>
              <div className="row spread">
                <button className="small ghost" disabled={dayIdx <= 0} onClick={() => setDayIdx(dayIdx - 1)} aria-label="Previous day">‹</button>
                <strong>{dayIdx === 0 ? 'Today' : new Date(day.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</strong>
                <button className="small ghost" disabled={dayIdx >= days.length - 1} onClick={() => setDayIdx(dayIdx + 1)} aria-label="Next day">›</button>
              </div>
              <div>{WMO[day.code] || ''} · {Math.round(day.max)}° / {Math.round(day.min)}° · 💧 {day.pop}% · 🌬 {fmtSpeed(day.wind)}</div>
              {day.sunrise && <div className="small">🌅 {clock(day.sunrise)} · 🌇 {clock(day.sunset)} · {daylight(day)}</div>}
              <HourlyTable day={dayIdx === 0 ? { ...day, hours: [...(day.hours || []), ...(days[1]?.hours || [])].slice(0, 48) } : day} fromNow={dayIdx === 0} />
              {dayIdx === 0 && <p className="muted small">Next 24 hours. Use › for later days.</p>}
            </>
          ) : (
            <span className="muted">{wx.error ? 'Forecast unavailable. It saves here next time there is a connection.' : 'Loading…'}</span>
          )}
        </div>
      </div>
      <button className="small linkish" onClick={() => go(`trip/${tripId}/overview`)}>Full levels on Trip details</button>
    </aside>
  );
}
