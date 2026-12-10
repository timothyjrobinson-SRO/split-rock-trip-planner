import type { BoatKind, CatalogBoat } from '../data/canoeTypes';

export const COLOURS: Record<string, string> = { Red: '#d0342c', Orange: '#e8792b', Yellow: '#e9c53a', Blue: '#2f6fb3', Green: '#3f8f4a' };
export const colourHex = (c?: string, other?: string) => (c && COLOURS[c]) || (c === 'Other' && other && /^#|^[a-z]+$/i.test(other.trim()) ? cssColour(other) : '#9a8a70');
function cssColour(name: string) {
  const s = new Option().style;
  s.color = name.trim().toLowerCase();
  return s.color ? name.trim().toLowerCase() : '#9a8a70';
}

/** Rough interior volume: length × width × centre depth × a hull fullness factor (about 0.45 for a canoe). */
export function interiorLitres(b?: Pick<CatalogBoat, 'lengthCm' | 'widthCm' | 'depthCm'>) {
  if (!b?.lengthCm || !b.widthCm || !b.depthCm) return undefined;
  return Math.round(((b.lengthCm * b.widthCm * b.depthCm) / 1000) * 0.45);
}
const ftIn = (cm?: number) => (cm ? `${Math.floor(cm / 30.48)}' ${Math.round((cm / 2.54) % 12)}"` : '?');
const inch = (cm?: number) => (cm ? `${(cm / 2.54).toFixed(1)}"` : '?');

export type Outfit = { tandem?: string[]; solo?: string[] };

/**
 * Plan (top) view and side profile drawn from the published length, width, depth and rocker,
 * tinted with the boat's colour, with seats and outfitting marked. Bow is on the right.
 */
export function BoatSchematic({ spec, kind, colour = '#9a8a70', outfit, compact }: { spec?: Partial<CatalogBoat>; kind: BoatKind; colour?: string; outfit?: Outfit; compact?: boolean }) {
  const L = spec?.lengthCm || (kind === 'Kayak' ? 300 : kind === 'Solo canoe' ? 440 : 490);
  const W = spec?.widthCm || (kind === 'Kayak' ? 70 : 84);
  const D = spec?.depthCm || 36;
  const bowD = spec?.bowDepthCm || D * 1.4;
  const rockerCm = parseRockerCm(spec?.rocker) ?? (kind === 'Kayak' ? 8 : 6);
  // Drawing scale: fit the length into 560 px.
  const s = 560 / L;
  const x0 = 30;
  const w = W * s;
  const cyPlan = 20 + w / 2 + 8;
  const hullPlan = kind === 'Kayak'
    ? `M${x0} ${cyPlan} C ${x0 + L * s * 0.25} ${cyPlan - w / 2}, ${x0 + L * s * 0.75} ${cyPlan - w / 2}, ${x0 + L * s} ${cyPlan} C ${x0 + L * s * 0.75} ${cyPlan + w / 2}, ${x0 + L * s * 0.25} ${cyPlan + w / 2}, ${x0} ${cyPlan} Z`
    : `M${x0} ${cyPlan} C ${x0 + L * s * 0.12} ${cyPlan - w * 0.62}, ${x0 + L * s * 0.88} ${cyPlan - w * 0.62}, ${x0 + L * s} ${cyPlan} C ${x0 + L * s * 0.88} ${cyPlan + w * 0.62}, ${x0 + L * s * 0.12} ${cyPlan + w * 0.62}, ${x0} ${cyPlan} Z`;
  const X = (frac: number) => x0 + L * s * frac; // 0 = stern, 1 = bow
  const solo = outfit?.solo || [];
  const tandem = outfit?.tandem || [];
  const has = (k: string) => solo.includes(k) || tandem.includes(k);
  const isTandemBoat = kind === 'Tandem canoe';
  // Seat positions (fraction from stern). Solo-paddling a tandem: sit just behind centre facing the stern ("backwards").
  const seats: { at: number; label: string; kneel?: boolean }[] = kind === 'Kayak' ? [{ at: 0.45, label: 'Cockpit' }]
    : kind === 'Solo canoe' ? [{ at: 0.47, label: 'Solo seat', kneel: true }]
    : [{ at: 0.12, label: 'Stern seat' }, { at: 0.82, label: 'Bow seat' }];
  const soloPos = isTandemBoat && solo.length ? 0.57 : undefined; // behind centre when turned around
  const sideTop = cyPlan + w / 2 + (compact ? 24 : 38);
  const dS = Math.min(D * s * 1.6, 46);
  const bowS = Math.min(bowD * s * 1.6, 70);
  const rk = Math.min(rockerCm * s * 1.6, 18);
  const sideY = sideTop + bowS;
  const side = `M${x0} ${sideTop + bowS - dS - (bowS - dS)} L${x0 + 8} ${sideY - rk * 0.2} Q ${X(0.5)} ${sideY + rk + 2}, ${X(1) - 8} ${sideY - rk * 0.2} L${X(1)} ${sideTop} Q ${X(0.5)} ${sideTop + bowS - dS + 6}, ${x0} ${sideTop} Z`;
  const H = sideY + rk + (compact ? 10 : 34);
  const fill = colour;
  return (
    <svg className="schematic" viewBox={`0 0 620 ${H}`} role="img" aria-label={`${kind} schematic`}>
      {/* Plan view */}
      <path d={hullPlan} fill={fill} fillOpacity={0.32} stroke={fill} strokeWidth={2} />
      <path d={hullPlan} fill="none" stroke="#5a4a32" strokeWidth={1} strokeOpacity={0.6} />
      {kind !== 'Kayak' && <line x1={X(0.5)} y1={cyPlan - w * 0.46} x2={X(0.5)} y2={cyPlan + w * 0.46} stroke="#8a6a3d" strokeWidth={3} />}
      {kind === 'Kayak' && <ellipse cx={X(0.45)} cy={cyPlan} rx={L * s * 0.09} ry={w * 0.32} fill="#fff" fillOpacity={0.6} stroke="#5a4a32" />}
      {seats.map((st) => (
        <g key={st.label}>
          {kind !== 'Kayak' && <rect x={X(st.at) - 9} y={cyPlan - w * 0.38} width={18} height={w * 0.76} rx={3} fill="#c9a66b" stroke="#8a6a3d" />}
          {!compact && <text x={X(st.at)} y={cyPlan - w / 2 - 6} fontSize="11" textAnchor="middle" fill="#5a4a32">{st.label}</text>}
        </g>
      ))}
      {soloPos != null && (
        <g>
          <rect x={X(soloPos) - 8} y={cyPlan - w * 0.3} width={16} height={w * 0.6} rx={3} fill="#9b7b4a" />
          {!compact && <text x={X(soloPos)} y={cyPlan + w / 2 + 14} fontSize="10" textAnchor="middle" fill="#5a4a32">solo: facing stern ◂</text>}
        </g>
      )}
      {has('Kneeling Pads') && [...(tandem.includes('Kneeling Pads') ? [0.17, 0.77] : []), ...(solo.includes('Kneeling Pads') ? [soloPos ?? 0.47] : [])].map((f, i) => (
        <rect key={'kp' + i} x={X(f) - 14} y={cyPlan - w * 0.28} width={10} height={w * 0.56} rx={2} fill="#333" fillOpacity={0.55} />
      ))}
      {has('Thigh straps') && [...(tandem.includes('Thigh straps') ? [0.17, 0.77] : []), ...(solo.includes('Thigh straps') ? [soloPos ?? 0.47] : [])].map((f, i) => (
        <g key={'ts' + i} stroke="#1f4e5f" strokeWidth={2}>
          <line x1={X(f) - 4} y1={cyPlan - w * 0.12} x2={X(f) - 26} y2={cyPlan - w * 0.42} />
          <line x1={X(f) - 4} y1={cyPlan + w * 0.12} x2={X(f) - 26} y2={cyPlan + w * 0.42} />
        </g>
      ))}
      {has('Floatation Cage') && (
        <g fill="none" stroke="#2f7487" strokeDasharray="4 3" strokeWidth={1.5}>
          <rect x={X(0.86)} y={cyPlan - w * 0.26} width={L * s * 0.1} height={w * 0.52} rx={6} />
          <rect x={X(0.04)} y={cyPlan - w * 0.26} width={L * s * 0.07} height={w * 0.52} rx={6} />
          {solo.length > 0 && <rect x={X(0.22)} y={cyPlan - w * 0.32} width={L * s * 0.2} height={w * 0.64} rx={6} />}
        </g>
      )}
      {has('Grab Handles') && [x0 + 6, X(1) - 6].map((x, i) => <circle key={'gh' + i} cx={x} cy={cyPlan} r={4} fill="none" stroke="#333" strokeWidth={1.5} />)}
      {!compact && <text x={X(1) + 4} y={cyPlan + 4} fontSize="11" fill="#5a4a32">BOW</text>}

      {/* Side profile with rocker */}
      <path d={side} fill={fill} fillOpacity={0.25} stroke={fill} strokeWidth={2} />
      {has('Skid plates') && [x0 + 4, X(1) - 4].map((x, i) => <circle key={'sp' + i} cx={x} cy={sideY - rk * 0.2 - 4} r={6} fill="#333" fillOpacity={0.5} />)}
      {!compact && (
        <g fontSize="11" fill="#5a4a32">
          <text x={x0} y={H - 18}>Length {ftIn(spec?.lengthCm)} ({spec?.lengthCm ? Math.round(spec.lengthCm) + ' cm' : '?'}) · Width {inch(spec?.widthCm)} · Centre depth {inch(spec?.depthCm)}{spec?.bowDepthCm ? ` · Bow ${inch(spec.bowDepthCm)}` : ''}{spec?.rocker ? ` · Rocker ${spec.rocker}` : ''}</text>
          <text x={x0} y={H - 4}>{interiorLitres(spec) ? `Interior volume about ${interiorLitres(spec)} L (estimate from length × width × depth)` : 'Interior volume: not enough specs to estimate'}{!spec?.lengthCm ? ' · drawing uses typical proportions' : ''}</text>
        </g>
      )}
    </svg>
  );
}

function parseRockerCm(r?: string) {
  if (!r) return undefined;
  const m = r.match(/([\d.]+)\s*(?:"|in|inch)/i);
  if (m) return +m[1] * 2.54;
  const c = r.match(/([\d.]+)\s*cm/i);
  if (c) return +c[1];
  const mm = r.match(/([\d.]+)\s*mm/i);
  if (mm) return +mm[1] / 10;
  return undefined;
}
