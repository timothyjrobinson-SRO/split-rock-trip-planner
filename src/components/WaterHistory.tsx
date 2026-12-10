import { useEffect, useMemo, useState } from 'react';
import { cached, keep } from '../lib/live';
import { Loader } from './ui';

type Pt = { md: string; d: number; median: number; lo: number; hi: number; n: number };

/**
 * Historical flow for the trip window: the median and the range of daily mean flow on the same
 * calendar days over the last 15 years, from Environment and Climate Change Canada (Water Office).
 * With no trip dates yet it shows the next 30 days.
 */
export function WaterHistory({ station, start, end, url, bands }: { station: string; start?: string; end?: string; url?: string; bands?: { label: string; minCms?: number; maxCms?: number }[] }) {
  const win = useMemo(() => {
    const s = start ? new Date(start + 'T12:00:00') : new Date();
    const e = end ? new Date(end + 'T12:00:00') : new Date(s.getTime() + 30 * 864e5);
    const a = new Date(s.getTime() - 7 * 864e5), b = new Date(e.getTime() + 7 * 864e5);
    const days: { md: string; label: string; inTrip: boolean }[] = [];
    for (let t = a.getTime(); t <= b.getTime(); t += 864e5) { const d = new Date(t); days.push({ md: d.toISOString().slice(5, 10), label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), inTrip: t >= s.getTime() - 1 && t <= e.getTime() + 1 }); }
    return days;
  }, [start, end]);
  const key = `hist:${station}`;
  const [rows, setRows] = useState<{ DATE: string; DISCHARGE: number | null }[] | null>(() => cached<{ DATE: string; DISCHARGE: number | null }[]>(key)?.data || null);
  const [err, setErr] = useState('');
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    if (!station) return;
    const y = new Date().getFullYear();
    const q = `https://api.weather.gc.ca/collections/hydrometric-daily-mean/items?f=json&STATION_NUMBER=${station}&datetime=${y - 15}-01-01/${y}-12-31&properties=DATE,DISCHARGE&skipGeometry=true&limit=10000`;
    fetch(q).then((r) => r.json()).then((j) => { const r = (j.features || []).map((f: any) => f.properties); setRows(r); keep(key, r); }).catch((e) => setErr(String(e.message || e)));
  }, [station, key]);
  const pts: Pt[] = useMemo(() => {
    if (!rows) return [];
    const by = new Map<string, number[]>();
    for (const r of rows) if (r.DISCHARGE != null) { const md = r.DATE.slice(5, 10); (by.get(md) || by.set(md, []).get(md)!).push(r.DISCHARGE); }
    return win.map((w, i) => { const v = (by.get(w.md) || []).slice().sort((x, y) => x - y); return { md: w.md, d: i, median: v.length ? v[Math.floor(v.length / 2)] : NaN, lo: v[0] ?? NaN, hi: v[v.length - 1] ?? NaN, n: v.length }; });
  }, [rows, win]);
  if (!station) return <p className="muted small">No Water Office gauge for this destination, so there's no historical record to show.</p>;
  if (err && !rows) return <p className="warn small">Couldn't load the historical record ({err}). {url && <a href={url} target="_blank" rel="noreferrer">Open the gauge on Water Office</a>}</p>;
  if (!rows) return <Loader label="Loading the historical record" />;
  const ok = pts.filter((p) => !isNaN(p.median));
  if (!ok.length) return <p className="muted small">The gauge has no flow record for these dates.</p>;
  const W = 640, H = 220, L = 44, R = 12, T = 12, B = 28;
  const max = Math.max(...ok.map((p) => p.hi)) * 1.08;
  const x = (i: number) => L + (i / Math.max(1, win.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const line = ok.map((p, k) => `${k ? 'L' : 'M'}${x(p.d).toFixed(1)},${y(p.median).toFixed(1)}`).join('');
  const area = ok.map((p, k) => `${k ? 'L' : 'M'}${x(p.d).toFixed(1)},${y(p.hi).toFixed(1)}`).join('') + ok.slice().reverse().map((p) => `L${x(p.d).toFixed(1)},${y(p.lo).toFixed(1)}`).join('') + 'Z';
  const tripIdx = win.map((w, i) => (w.inTrip ? i : -1)).filter((i) => i >= 0);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round((max * f) / 5) * 5).filter((v, i, a) => a.indexOf(v) === i);
  const step = Math.ceil(win.length / 6);
  const h = hover != null ? pts[hover] : null;
  const years = Math.max(...ok.map((p) => p.n));
  return (
    <figure className="waterhist">
      <figcaption><strong>Flow on these dates in past years</strong> <span className="muted small">(m³/s, daily mean, {years} years of record)</span></figcaption>
      <div className="charthost" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Historical flow for the trip dates"
          onMouseMove={(e) => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W; setHover(Math.max(0, Math.min(win.length - 1, Math.round(((px - L) / (W - L - R)) * (win.length - 1))))); }}>
          {tripIdx.length > 0 && <rect x={x(tripIdx[0])} y={T} width={Math.max(2, x(tripIdx[tripIdx.length - 1]) - x(tripIdx[0]))} height={H - T - B} fill="var(--sky)" opacity=".45" />}
          {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{v}</text></g>)}
          {(bands || []).filter((b) => b.minCms != null && b.minCms < max).map((b) => <g key={b.label}><line x1={L} x2={W - R} y1={y(b.minCms!)} y2={y(b.minCms!)} stroke="var(--muted)" strokeDasharray="3 4" /><text x={W - R - 2} y={y(b.minCms!) - 3} textAnchor="end" fontSize="10" fill="var(--muted)">{b.label}</text></g>)}
          <path d={area} fill="var(--brand2)" opacity=".16" />
          <path d={line} fill="none" stroke="var(--brand2)" strokeWidth="2" strokeLinejoin="round" />
          {win.map((w, i) => (i % step === 0 ? <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--muted)">{w.label}</text> : null))}
          {h && !isNaN(h.median) && <><line x1={x(h.d)} x2={x(h.d)} y1={T} y2={H - B} stroke="var(--ink)" opacity=".35" /><circle cx={x(h.d)} cy={y(h.median)} r="4.5" fill="var(--brand2)" stroke="#fff" strokeWidth="2" /></>}
        </svg>
        {h && !isNaN(h.median) && (
          <div className="charttip" style={{ left: `${(x(h.d) / W) * 100}%` }}>
            <strong>{win[h.d].label}</strong><br />Median {h.median.toFixed(1)} m³/s<br /><span className="muted">Range {h.lo.toFixed(1)} to {h.hi.toFixed(1)}</span>
          </div>
        )}
      </div>
      <p className="muted small">Line: median flow. Shaded band: lowest to highest in the record. {start ? 'Blue panel: your trip dates.' : 'No trip dates yet, so this shows the next 30 days.'} Source: Environment and Climate Change Canada{url ? <>, <a href={url} target="_blank" rel="noreferrer">Water Office gauge {station}</a></> : ''}.</p>
      <details className="small"><summary>Table view</summary>
        <table className="facts-table"><thead><tr><th>Date</th><th>Median</th><th>Low</th><th>High</th></tr></thead>
          <tbody>{pts.filter((p) => !isNaN(p.median)).map((p) => <tr key={p.md}><td>{win[p.d].label}</td><td>{p.median.toFixed(1)}</td><td>{p.lo.toFixed(1)}</td><td>{p.hi.toFixed(1)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
