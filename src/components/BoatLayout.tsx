import { useEffect, useId, useState } from 'react';
import { HULLS, drawHull, hullById, hullName, type Hull, type PackZoneDef } from '../data/hulls';
import { ITEMS, LAYOUTS, LOADOUTS, halfWidthAt, packZone, type BoatLoad, type ItemKind, type LayoutKind, type LoadItem } from '../data/loadout';

/** Every boat is drawn on the same 600 cm wide canvas, so boats compare at the same scale. */
const VW = 600;
const X0 = 30;

export type SeatedPaddler = { seat: 'bow' | 'stern' | 'solo'; name: string; side?: string };

/**
 * Overhead view of a boat drawn from its real length and width: stick-figure paddlers in their
 * seats with the paddle on their side, and the load (barrels, packs, dog…) placed in each space.
 */
export function BoatLayout({ L, W, layout, colour, paddlers, load }: { L: number; W: number; layout: LayoutKind; colour?: string; paddlers: SeatedPaddler[]; load: BoatLoad }) {
  const clip = useId().replace(/:/g, '');
  const def = LAYOUTS[layout];
  const CY = W / 2 + 52;
  const H = W + 104;
  const X = (f: number) => X0 + L * f;
  const hull = layout === 'kayak'
    ? `M${X0} ${CY} C ${X(0.25)} ${CY - W / 2}, ${X(0.75)} ${CY - W / 2}, ${X(1)} ${CY} C ${X(0.75)} ${CY + W / 2}, ${X(0.25)} ${CY + W / 2}, ${X0} ${CY} Z`
    : `M${X0} ${CY} C ${X(0.12)} ${CY - W * 0.62}, ${X(0.88)} ${CY - W * 0.62}, ${X(1)} ${CY} C ${X(0.88)} ${CY + W * 0.62}, ${X(0.12)} ${CY + W * 0.62}, ${X0} ${CY} Z`;
  const fill = colour || '#c9a66b';
  // Paddle sides: use each paddler's own side; in a tandem with no preference, take the opposite of the partner.
  const sideOf = (p?: SeatedPaddler, other?: SeatedPaddler): 1 | -1 => {
    const s = p?.side === 'Left' ? -1 : p?.side === 'Right' ? 1 : 0;
    if (s) return s;
    const o = other?.side === 'Left' ? -1 : other?.side === 'Right' ? 1 : 0;
    return o ? (-o as 1 | -1) : p?.seat === 'bow' ? 1 : -1;
  };
  return (
    <svg className="boatlayout" viewBox={`0 0 ${VW} ${H}`} role="img" aria-label={`Overhead view of the boat, ${Math.round(L)} cm long and ${Math.round(W)} cm wide`}>
      <defs><clipPath id={clip}><path d={hull} /></clipPath></defs>
      <path d={hull} fill={fill} fillOpacity={0.28} stroke={fill} strokeWidth={2.5} />
      <path d={hull} fill="none" stroke="#5a4a32" strokeOpacity={0.55} strokeWidth={1} />
      {/* The spaces, then what's packed in them */}
      <g clipPath={`url(#${clip})`}>
        {def.zones.map((z, n) => {
          const items = load.zones[z.id] || [];
          const pk = packZone(z, items, L, W);
          const hasFloat = items.some((i) => i.kind === 'float');
          const paddles = items.filter((i) => i.kind === 'paddle').length;
          return (
            <g key={z.id}>
              <rect x={X(z.from)} y={CY - W / 2} width={(z.to - z.from) * L} height={W} fill={pk.over ? '#e5484d' : '#ffffff'} fillOpacity={pk.over ? 0.18 : 0.22} stroke={pk.over ? '#c62828' : '#5a4a32'} strokeOpacity={0.5} strokeDasharray="5 4" />
              {hasFloat && <rect x={X(z.from)} y={CY - W / 2} width={(z.to - z.from) * L} height={W} fill="#1aa0d8" fillOpacity={0.35} />}
              {Array.from({ length: paddles }, (_, k) => <line key={k} x1={X(z.from) + 4} x2={X(z.from) + Math.min(150, (z.to - z.from) * L + 60)} y1={CY + 10 + k * 6} y2={CY + 10 + k * 6} stroke="#5a3d1a" strokeWidth={3} strokeLinecap="round" />)}
              {pk.placed.map((p) => {
                const it = ITEMS[p.kind];
                const cx = p.x + p.len / 2;
                const cy = CY + p.y + p.wid / 2;
                return (
                  <g key={p.i}>
                    {it.shape === 'circle' && <circle cx={cx} cy={cy} r={p.len / 2 - 1} fill="#2f6fb3" fillOpacity={0.85} stroke="#0a0f5c" />}
                    {it.shape === 'rect' && <rect x={p.x + 1} y={cy - p.wid / 2 + 1} width={p.len - 2} height={p.wid - 2} rx={6} fill={p.kind === 'foodpack' ? '#3f8f4a' : '#e8792b'} fillOpacity={0.85} stroke="#5a3d1a" />}
                    {it.shape === 'oval' && <ellipse cx={cx} cy={cy} rx={p.len / 2 - 1} ry={p.wid / 2 - 1} style={{ fill: p.kind === 'dog' ? '#9b7b4a' : 'var(--t1)' }} fillOpacity={0.8} stroke="#3d2a12" />}
                    <text x={cx} y={cy + (p.label ? 12 : 6)} fontSize={16} textAnchor="middle">{it.icon}</text>
                    {p.label && <text x={cx} y={cy - 3} fontSize={9.5} textAnchor="middle" fill="#fff" fontWeight={700}>{p.label}</text>}
                  </g>
                );
              })}
              <text x={X((z.from + z.to) / 2)} y={CY + W * 0.36} fontSize={10} textAnchor="middle" fill="#5a4a32" fontWeight={700}>{n + 1}</text>
            </g>
          );
        })}
      </g>
      {/* Seats, yoke and thwarts */}
      {def.stations.map((st) => {
        const hw = halfWidthAt(W, st.at);
        return st.kind === 'seat'
          ? <rect key={st.label} x={X(st.at) - 8} y={CY - hw * 0.82} width={16} height={hw * 1.64} rx={3} fill="#c9a66b" stroke="#8a6a3d" />
          : <line key={st.label} x1={X(st.at)} x2={X(st.at)} y1={CY - hw * 0.96} y2={CY + hw * 0.96} stroke="#8a6a3d" strokeWidth={st.kind === 'yoke' ? 5 : 3} />;
      })}
      {/* Paddlers */}
      {def.stations.filter((st) => st.seat).map((st) => {
        const p = paddlers.find((x) => x.seat === st.seat) || (st.seat === 'solo' ? paddlers[0] : undefined);
        const other = paddlers.find((x) => x !== p);
        const sx = X(st.at);
        const hw = halfWidthAt(W, st.at);
        if (!p) return <text key={st.label} x={sx} y={CY - hw - 10} fontSize={11} textAnchor="middle" fill="#8a8a8a">Open seat</text>;
        const sd = sideOf(p, other);
        const grip = { x: sx + 20, y: CY - sd * 10 };
        const blade = { x: sx + 34, y: CY + sd * (hw + 26) };
        const low = { x: grip.x + (blade.x - grip.x) * 0.55, y: grip.y + (blade.y - grip.y) * 0.55 };
        return (
          <g key={st.label} className="paddler">
            <line x1={sx} y1={CY - 17} x2={grip.x} y2={grip.y} stroke="#0a0f5c" strokeWidth={4} strokeLinecap="round" />
            <line x1={sx} y1={CY + 17} x2={low.x} y2={low.y} stroke="#0a0f5c" strokeWidth={4} strokeLinecap="round" />
            <line x1={grip.x} y1={grip.y} x2={blade.x} y2={blade.y} stroke="#5a3d1a" strokeWidth={3.5} strokeLinecap="round" />
            <ellipse cx={blade.x} cy={blade.y} rx={15} ry={5.5} fill="#e9c53a" stroke="#5a3d1a" />
            <ellipse cx={sx} cy={CY} rx={10} ry={21} style={{ fill: 'var(--t1)' }} stroke="#0a0f5c" strokeWidth={1.5} />
            <circle cx={sx + 4} cy={CY} r={9} fill="#f2c9a0" stroke="#0a0f5c" strokeWidth={1.5} />
            <text x={sx} y={sd === 1 ? CY - hw - 10 : CY + hw + 20} fontSize={13} textAnchor="middle" fill="#0a0f5c" fontWeight={700}>{p.name}</text>
            <text x={sx} y={sd === 1 ? CY - hw - 24 : CY + hw + 33} fontSize={9.5} textAnchor="middle" fill="#5a4a32">{st.seat === 'solo' ? 'solo' : st.seat}{p.side === 'Left' || p.side === 'Right' ? `, paddles ${p.side.toLowerCase()}` : ''}</text>
          </g>
        );
      })}
      <text x={X(1) + 6} y={CY + 4} fontSize={11} fill="#5a4a32">BOW ▸</text>
      {/* Scale bar: 1 metre */}
      <g fontSize={9.5} fill="#5a4a32">
        <line x1={X0} x2={X0 + 100} y1={H - 6} y2={H - 6} stroke="#5a4a32" strokeWidth={2} />
        <line x1={X0} x2={X0} y1={H - 10} y2={H - 2} stroke="#5a4a32" /><line x1={X0 + 100} x2={X0 + 100} y1={H - 10} y2={H - 2} stroke="#5a4a32" />
        <text x={X0 + 106} y={H - 3}>1 m · {Math.round(L)} × {Math.round(W)} cm</text>
      </g>
    </svg>
  );
}

/** Lay out the rest of the boat's space: start from a load-out model, then add or remove items in each space. */
export function LoadEditor({ L, W, layout, load, onChange, dogNames }: { L: number; W: number; layout: LayoutKind; load: BoatLoad; onChange: (l: BoatLoad) => void; dogNames: string[] }) {
  const def = LAYOUTS[layout];
  const [adding, setAdding] = useState<Record<string, ItemKind | ''>>({});
  const models = LOADOUTS.filter((m) => m.layout === layout);
  const set = (zone: string, items: LoadItem[]) => onChange({ ...load, layout, zones: { ...load.zones, [zone]: items } });
  const used = new Set(Object.values(load.zones).flat().filter((i) => i.kind === 'dog').map((i) => i.label));
  const add = (zone: string, kind: ItemKind) => {
    const label = kind === 'dog' ? dogNames.find((n) => !used.has(n)) : undefined;
    set(zone, [...(load.zones[zone] || []), { kind, ...(label ? { label } : {}) }]);
  };
  const tpl = LOADOUTS.find((m) => m.id === load.template);
  return (
    <div className="loadedit">
      <div className="row wrap">
        <label className="small">Start from a load-out model{' '}
          <select value={load.template || ''} onChange={(e) => {
            const m = LOADOUTS.find((x) => x.id === e.target.value);
            if (!m) return onChange({ layout, zones: {}, template: '' });
            const seen = new Set<string>();
            onChange({ layout, template: m.id, zones: Object.fromEntries(Object.entries(m.zones).map(([z, ks]) => [z, ks.map((kind) => { const label = kind === 'dog' ? dogNames.find((n) => !seen.has(n)) : undefined; if (label) seen.add(label); return { kind, ...(label ? { label } : {}) }; })])) });
          }}>
            <option value="">Empty boat</option>
            {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
      </div>
      {tpl && <p className="muted small">{tpl.note}</p>}
      <ol className="zones">
        {def.zones.map((z) => {
          const items = load.zones[z.id] || [];
          const pk = packZone(z, items, L, W);
          return (
            <li key={z.id} className={pk.over ? 'over' : ''}>
              <div className="row spread wrap">
                <strong>{z.label}</strong>
                <span className="muted small">{Math.round(pk.length)} cm long{pk.used ? `, ${Math.round(pk.used)} cm used` : ''}{pk.over ? '' : ''}</span>
              </div>
              {pk.over > 0 && <div className="warn small">Doesn't fit: about {Math.round(pk.over)} cm too long. Move something to another space.</div>}
              <div className="chips">
                {items.map((it, i) => (
                  <span key={i} className="chip on">{ITEMS[it.kind].icon} {it.label || ITEMS[it.kind].label}
                    <button className="ghost small" aria-label="Remove" onClick={() => set(z.id, items.filter((_, k) => k !== i))}>✕</button>
                  </span>
                ))}
                <select className="addsel" value={adding[z.id] || ''} onChange={(e) => { const k = e.target.value as ItemKind; if (k) add(z.id, k); setAdding({ ...adding, [z.id]: '' }); }}>
                  <option value="">+ Add…</option>
                  {(Object.keys(ITEMS) as ItemKind[]).map((k) => <option key={k} value={k}>{ITEMS[k].icon} {ITEMS[k].label}</option>)}
                </select>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * Where packs go in a whitewater tandem (v0.30): three slim spaces for 20 L boat bags (behind the
 * stern seat's thwart, ahead of the bow paddler's knees, and behind the bow seat) and four large
 * spaces either side of the yoke for 60 L barrels or 70 to 115 L dry bags. Numbered left to right.
 */
export const PACK_ZONES: { n: number; kind: 'bag' | 'large'; x: number; y: number; w: number; h: number }[] = [
  { n: 1, kind: 'bag', x: 369, y: 468, w: 24, h: 104 },
  { n: 2, kind: 'large', x: 398, y: 461, w: 85, h: 56 },
  { n: 3, kind: 'large', x: 398, y: 523, w: 85, h: 56 },
  { n: 4, kind: 'large', x: 517, y: 461, w: 74, h: 56 },
  { n: 5, kind: 'large', x: 517, y: 523, w: 74, h: 56 },
  { n: 6, kind: 'bag', x: 597, y: 467, w: 22, h: 106 },
  { n: 7, kind: 'bag', x: 715, y: 473, w: 26, h: 94 },
];
export const ZONE_KIND_LABEL = { bag: '20 L boat bag', large: 'Large: 60 L barrel or 70–115 L dry bag' };

/** Large spaces next to each other on the same side of the yoke can be merged into one (v0.31). */
export const MERGE_PAIRS: Record<number, number> = { 2: 3, 3: 2, 4: 5, 5: 4 };
export type Zone = { n: number; name: string; kind: 'bag' | 'large'; x: number; y: number; w: number; h: number; merged?: boolean };
/** The spaces as drawn, with merged pairs joined. A merged pair is known by its first number. */
export function zonesWith(merged: number[] = [], base: PackZoneDef[] = PACK_ZONES): Zone[] {
  const out: Zone[] = [];
  for (const z of base) {
    const lead = Math.min(z.n, MERGE_PAIRS[z.n] ?? z.n);
    if (MERGE_PAIRS[z.n] && merged.includes(lead)) {
      if (z.n !== lead) continue;
      const o = base.find((q) => q.n === MERGE_PAIRS[z.n])!;
      out.push({ ...z, name: `${z.n}–${o.n}`, y: z.y, h: o.y + o.h - z.y, merged: true });
    } else out.push({ ...z, name: String(z.n) });
  }
  return out;
}

/** True on screens wide enough for labels with lines beside the drawing. */
export function useWide(q = '(min-width: 700px)') {
  const get = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(q).matches;
  const [wide, setWide] = useState(get);
  useEffect(() => {
    if (!window.matchMedia) return;
    const m = window.matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, [q]);
  return wide;
}

const TOP_ROW = new Set([1, 2, 4, 6]);
/** With labels beside it, the boat is drawn 25% smaller: the view is this much wider than the boat (860 for the Canyon). */
let CALL_W = 860 / 0.75;
let CALL_X0 = 500 - CALL_W / 2;
type Callout = { z: Zone; text: string; top: boolean; ax: number; ay: number; left: number; w: number };
/** Place the labels in a row above and a row below the boat, in the same order as their spaces. `fs` is the text size in drawing units. */
function layoutCallouts(zones: Zone[], labels: Record<number, string>, fs: number): Callout[] {
  const out: Callout[] = [];
  for (const top of [true, false]) {
    const row = zones
      .filter((z) => labels[z.n])
      .filter((z) => (z.merged ? (z.n === 2) === top : TOP_ROW.has(z.n) === top))
      .map((z) => {
        const text = labels[z.n].length > 30 ? labels[z.n].slice(0, 29) + '…' : labels[z.n];
        const badge = (z.name.length > 1 ? 2.4 : 1.4) * fs;
        const w = badge + fs * 0.5 + text.length * fs * 0.54;
        const ax = z.x + z.w / 2;
        return { z, text, top, ax, ay: top ? z.y + 7 : z.y + z.h - 7, w, left: ax - badge / 2 };
      })
      .sort((a, b) => a.ax - b.ax);
    const GAP = fs * 1.2, MIN = CALL_X0 + 8, MAX = CALL_X0 + CALL_W - 8;
    for (let i = 0; i < row.length; i++) row[i].left = Math.max(row[i].left, i ? row[i - 1].left + row[i - 1].w + GAP : MIN);
    for (let i = row.length - 1; i >= 0; i--) row[i].left = Math.min(row[i].left, (i < row.length - 1 ? row[i + 1].left - GAP : MAX) - row[i].w);
    for (let i = 0; i < row.length; i++) row[i].left = Math.max(row[i].left, MIN);
    // Balance the row (v0.42): shift it so the lines lean left and right evenly instead of all
    // leaning right, then keep it inside the drawing.
    if (row.length) {
      const lean = row.reduce((s, c) => s + (c.left + c.w / 2 - c.ax), 0) / row.length;
      const first = row[0].left, last = row[row.length - 1].left + row[row.length - 1].w;
      const shift = Math.max(MIN - first, Math.min(MAX - last, -lean));
      row.forEach((c) => (c.left += shift));
    }
    out.push(...row);
  }
  return out;
}

/** The drawing used for a solo boat with no hull chosen, and for any other canoe. */
export const defaultHull = (solo?: boolean) => hullById(solo ? 'esquif-pocket-canyon' : 'esquif-canyon')!;

/**
 * The boat plan's drawing (v0.29): a canoe seen from above in the style of the Split Rock canoe
 * diagrams, with no paddlers. Since v0.76 each hull (data/hulls.ts) is drawn at its real length and
 * width with the same outfitting; boats with no hull chosen are drawn as a Canyon, or a Pocket Canyon
 * when paddled solo.
 * With `labels`/`onZone`, the pack spaces are shaded and numbered; tap one to say what goes there.
 * With `callouts`, labelled spaces are named in rows above and below the boat, joined by lines.
 */
export function CanyonTop({ solo, hull, label, labels, merged, onZone, callouts, pxWidth }: { solo?: boolean; hull?: Hull; label?: string; labels?: Record<number, string>; merged?: number[]; onZone?: (n: number) => void; callouts?: boolean; pxWidth?: number }) {
  const h = hull || defaultHull(solo);
  const d = drawHull(h);
  const cid = useId().replace(/:/g, '');
  const zones = zonesWith(merged, d.zones);
  const withCalls = !!(labels && callouts);
  // The boat with its grab loops, never narrower than the Canyon's 860 so every boat is drawn at the same scale.
  const span = Math.max(860, d.x1 - d.x0 + 64);
  CALL_W = span / 0.75;
  CALL_X0 = 500 - CALL_W / 2;
  // Text in the labels is shown at the page's regular size (14 px), whatever the drawing's width.
  const scale = withCalls && pxWidth ? pxWidth / CALL_W : 1.25;
  const fs = 14 / scale;
  const calls = withCalls ? layoutCallouts(zones, labels!, fs) : [];
  const px = (x: number) => x;
  const py = (y: number) => y;
  // Room above and below the boat only for the rows that have labels.
  const top = calls.some((c) => c.top), bottom = calls.some((c) => !c.top);
  const yTop = 520 - d.halfMax - 5, yBot = 520 + d.halfMax + 5;
  // Label rows sit well clear of the hull, with a little room beyond them.
  const gapY = fs * 2.9;
  const topRow = yTop - gapY, botRow = yBot + gapY;
  const y0 = top ? topRow - fs * 1.1 : yTop, y1 = bottom ? botRow + fs * 1.1 : yBot;
  const view = withCalls ? `${CALL_X0} ${y0} ${CALL_W} ${y1 - y0}` : `${500 - span / 2} ${y0} ${span} ${y1 - y0}`;
  const badge = (z: Zone, cx: number, cy: number, r = 8.5) => {
    const w = z.name.length > 1 ? 30 : r * 2;
    return (
      <>
        <rect x={cx - w / 2} y={cy - r} width={w} height={r * 2} rx={r} />
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central">{z.name}</text>
      </>
    );
  };
  return (
    <svg className={'canyontop' + (calls.length ? ' tall' : '')} viewBox={view} role="img" aria-label={label || `Overhead drawing of an ${hullName(h)} canoe`}>
      <g>
        <g dangerouslySetInnerHTML={{ __html: d.svg }} />
        {labels && (
          <>
            <defs>
              <clipPath id={'hull' + cid}><path d={d.clip} /></clipPath>
              {/* v0.92: empty spaces are a pale wash with 45° stripes; filled ones are solid. */}
              <pattern id={'pzs-large' + cid} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="8" height="8" fill="rgba(234,32,136,.08)" /><rect width="3" height="8" fill="rgba(234,32,136,.30)" />
              </pattern>
              <pattern id={'pzs-bag' + cid} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="8" height="8" fill="rgba(52,66,190,.08)" /><rect width="3" height="8" fill="rgba(52,66,190,.32)" />
              </pattern>
            </defs>
            <g clipPath={`url(#hull${cid})`}>
              {zones.map((z) => {
                const text = labels[z.n] || '';
                return (
                  <g key={z.n} className={'pz pz-' + z.kind + (text ? ' filled' : '')} role="button" tabIndex={0}
                    aria-label={`Space ${z.name}, ${ZONE_KIND_LABEL[z.kind]}: ${text || 'empty'}. Tap to label it.`}
                    onClick={() => onZone?.(z.n)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onZone?.(z.n); } }}>
                    <rect x={z.x} y={z.y} width={z.w} height={z.h} rx={z.kind === 'bag' ? 9 : 10} style={text ? undefined : { fill: `url(#pzs-${z.kind}${cid})` }} />
                  </g>
                );
              })}
            </g>
            {zones.map((z) => (
              <g key={'n' + z.n} className={'pz-num pz-' + z.kind} aria-hidden="true">
                {badge(z, z.x + z.w / 2, z.y + z.h / 2)}
              </g>
            ))}
          </>
        )}
      </g>
      {calls.map((c) => {
        const r = fs * 0.62;
        const bw = c.z.name.length > 1 ? fs * 2.1 : r * 2;
        const bx = c.left + bw / 2;
        const by = c.top ? topRow : botRow;
        return (
          <g key={'c' + c.z.n} className={'pz-call pz-' + c.z.kind} onClick={() => onZone?.(c.z.n)}>
            <path className="pz-lead" d={`M${px(c.ax)},${py(c.ay)} L${c.left + c.w / 2},${c.top ? by + r + 2 : by - r - 2}`} style={{ strokeWidth: 1.1 / scale }} />
            <circle className="pz-dot" cx={px(c.ax)} cy={py(c.ay)} r={2.6} />
            <g className={'pz-num pz-' + c.z.kind}>
              <rect x={bx - bw / 2} y={by - r} width={bw} height={r * 2} rx={r} style={{ strokeWidth: 1.2 / scale }} />
              <text x={bx} y={by} textAnchor="middle" dominantBaseline="central" style={{ fontSize: fs * 0.78 }}>{c.z.name}</text>
            </g>
            <text className="pz-calltext" x={c.left + bw + fs * 0.45} y={by} dominantBaseline="central" style={{ fontSize: fs }}>{c.text}</text>
          </g>
        );
      })}
    </svg>
  );
}

export { HULLS };
