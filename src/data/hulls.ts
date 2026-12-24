/**
 * Canoe hulls drawn from above for the boat plan's pack spaces (v0.76), in the style of the Split Rock
 * Esquif Canyon line drawing: hull, gunwales, deck plates, carry handles, float bags laced to D-rings,
 * knee pads, thigh straps, webbed seats, the portage yoke, each model's own thwarts (v0.76.1), and painters
 * coiled on the bags and tied to grab loops.
 *
 * Every hull is drawn at the same scale as the original Canyon drawing (1.6 drawing units per cm,
 * centred on x 500, y 520), so boats compare at their real sizes. The bow is on the left: both
 * paddlers face left, with their knee pads ahead of their seats.
 *
 * The outline. No maker publishes a plan view, so each outline is built from published numbers
 * (length, width at the gunwales, waterline width, depths, rocker, symmetry) and the makers' and
 * reviewers' descriptions of the ends. Half the width at a point is
 *     half-beam x (1 - u^p)^q
 * where u runs from 0 at the widest point to 1 at the stem. p sets how long the hull stays near full
 * width (fuller shoulders as p grows); q sets the stems (below 1 the ends stay blunt and full, 1 is a
 * fine, straight entry). The original Canyon drawing fits p 2.75, q 0.9 to within half a unit.
 */

export type HullEnd = { p: number; q: number };
export type Hull = {
  id: string;
  maker: string;
  model: string;
  /** Catalogue models (canoes.ts) that use this drawing. */
  catalogIds: string[];
  /** Typed make-and-model text that means this hull. */
  match: RegExp;
  lengthCm: number;
  /** Width as seen from above: the gunwale width, or the maximum width where that's all that's published. */
  widthCm: number;
  /** As the maker or source publishes it. */
  spec: { length: string; width: string };
  bow: HullEnd;
  stern: HullEnd;
  /** Where the hull is widest, as a share of the length behind the middle (0 for a symmetrical hull). */
  widestAft?: number;
  /** What the outline is based on, in plain words. */
  basis: string;
  /**
   * Thwarts as the boat comes from the maker (v0.76.1), besides the centre yoke. `bow`: a thwart just
   * behind the bow seat. `stern`: 'mid' for one halfway between the yoke and the stern seat, or a
   * distance in cm behind the yoke. Missing means a bow thwart only, as in the Canyon.
   */
  thwarts?: { bow?: boolean; stern?: 'mid' | number };
  /** Where the thwart layout comes from, and how sure it is. */
  thwartNote?: string;
};

const CANYON: HullEnd = { p: 2.75, q: 0.9 };

export const HULLS: Hull[] = [
  {
    id: 'esquif-canyon', maker: 'Esquif', model: 'Canyon', catalogIds: ['esquif-canyon'], match: /(^|\s)canyon/i,
    lengthCm: 500.4, widthCm: 88.9, spec: { length: '16′5″', width: '35″' }, bow: CANYON, stern: CANYON,
    thwarts: { bow: true }, thwartNote: 'Yoke and one thwart; owners report the thwart sits 10 to 12 inches behind the bow seat.',
    basis: 'The original Split Rock Canyon drawing. Esquif: 5.02 m by 88.9 cm, 11.4 cm (4.5″) of rocker at each end, symmetrical.',
  },
  {
    id: 'esquif-pocket-canyon', maker: 'Esquif', model: 'Pocket Canyon', catalogIds: ['esquif-pocket-canyon'], match: /pocket\s*canyon/i,
    lengthCm: 442, widthCm: 87.6, spec: { length: '14′6″', width: '34.5″' }, bow: CANYON, stern: CANYON,
    thwarts: { bow: true }, thwartNote: 'Esquif lists a yoke and one thwart but not where the thwart goes. Drawn like the Canyon (behind the bow seat); not confirmed.',
    basis: 'Esquif: 4.42 m by 87.6 cm, 10.2 cm (4″) of rocker at each end, 40.6 cm deep. Esquif calls it a smaller Canyon, so it keeps the Canyon’s lines: nearly the same width on a hull 58 cm shorter gives it fuller ends.',
  },
  {
    id: 'esquif-prospecteur-16', maker: 'Esquif', model: 'Prospecteur 16', catalogIds: ['esquif-prospecteur-16'], match: /prospect(eu|o)r\s*16|prospecteur(?!\s*1[57])/i,
    lengthCm: 487.7, widthCm: 88.9, spec: { length: '16′', width: '35″' }, bow: { p: 3.0, q: 1.0 }, stern: { p: 3.0, q: 1.0 },
    thwarts: { stern: 'mid' }, thwartNote: 'Esquif lists a yoke and one thwart. Esquif’s 16 and 17 ft Prospecteurs come from the Trailhead Prospector moulds, and the Esquif-built Trailhead 17 had a single stern thwart and no bow thwart, so it is drawn between the yoke and the stern seat. Likely, not confirmed for the 16.',
    basis: 'Esquif: 4.9 m by 89 cm, 7 cm (2.75″) of rocker, 35.6 cm deep, with the lines of the Chestnut Prospector: symmetrical, sharp stems that fill out quickly into full, flared shoulders.',
  },
  {
    id: 'esquif-prospecteur-15', maker: 'Esquif', model: 'Prospecteur 15', catalogIds: ['esquif-prospecteur-15'], match: /prospect(eu|o)r\s*15/i,
    lengthCm: 457.2, widthCm: 88.9, spec: { length: '15′', width: '35″' }, bow: { p: 3.0, q: 1.0 }, stern: { p: 3.0, q: 1.0 },
    thwarts: {}, thwartNote: 'An owner reports two seats and a yoke, with no thwarts.',
    basis: 'Esquif: 4.57 m by 88.9 cm, 2.75″ of rocker. Drawn with the Prospecteur 16’s Chestnut Prospector lines on the shorter hull.',
  },
  {
    id: 'esquif-prospecteur-17', maker: 'Esquif', model: 'Prospecteur 17', catalogIds: ['esquif-prospecteur-17'], match: /prospect(eu|o)r\s*17/i,
    lengthCm: 518.2, widthCm: 88.9, spec: { length: '17′', width: '35″' }, bow: { p: 3.0, q: 1.0 }, stern: { p: 3.0, q: 1.0 },
    thwarts: { stern: 'mid' }, thwartNote: 'Yoke and a single stern thwart, no bow thwart (review of the Esquif-built Royalex 17 ft Prospector).',
    basis: 'Esquif: 5.18 m by 88.9 cm, 3.5″ of rocker, 39.4 cm deep. Drawn with the Prospecteur 16’s Chestnut Prospector lines on the longer hull.',
  },
  {
    id: 'dagger-legend-16', maker: 'Dagger', model: 'Legend 16', catalogIds: ['dagger-legend-16', 'mad-river-legend-16'], match: /legend/i,
    lengthCm: 487.7, widthCm: 88.9, spec: { length: '16′', width: '35″' }, bow: { p: 3.3, q: 0.8 }, stern: { p: 3.3, q: 0.8 },
    thwarts: { stern: 'mid' }, thwartNote: 'Owners describe a centre yoke and one more thwart about midway between the yoke and the stern seat.',
    basis: 'Dagger Legend 16 (now made by Mad River from the same moulds): 16′, 35″ at the gunwales, 2″ of rocker, 14.5″ deep in the middle and 22″ at the bow. Symmetrical, with a straight midsection and blunt, rounded, flared ends.',
  },
  {
    id: 'old-town-appalachian', maker: 'Old Town', model: 'Appalachian', catalogIds: ['old-town-appalachian'], match: /appalachian/i,
    lengthCm: 487.7, widthCm: 88.9, spec: { length: '16′', width: '35″' }, bow: { p: 3.0, q: 0.85 }, stern: { p: 3.0, q: 0.85 },
    thwarts: { stern: 'mid' }, thwartNote: 'Old Town lists an ash yoke and thwart; Old Town’s manual names it the aft thwart, between the yoke and the stern seat.',
    basis: 'Old Town: 16′ by 35″ at the widest, 33.5″ at the 4″ waterline, 23″ deep at the stems and 15″ in the middle. A whitewater tripper with flared ends for dryness and lots of rocker: full, flared ends on a symmetrical hull.',
  },
  {
    id: 'swift-dumoine', maker: 'Swift', model: 'Dumoine', catalogIds: ['swift-dumoine'], match: /dumoine/i,
    lengthCm: 497.8, widthCm: 94, spec: { length: '16′4″', width: '37″' }, bow: { p: 2.8, q: 0.95 }, stern: { p: 2.9, q: 0.9 }, widestAft: 0.03,
    thwarts: { stern: 91 }, thwartNote: 'Yoke and a kneeling thwart, standard and structural (Swift); an owner puts it about 3 ft behind the yoke. No bow thwart.',
    basis: 'Swift (John Winters design): 16′4″, 37″ at the gunwales, 33.5″ at the waterline, 3″ of bow rocker and 2″ at the stern, 23″ at the bow, 20″ at the stern. Asymmetrical (Swede form), but only mildly: owners describe the widest point behind the middle and a slightly narrower bow with no flare, and Winters wrote that the most efficient touring shape widens to a point 1 to 5% of the length behind the middle. Drawn widest 3% behind the middle, with a bow only a little finer than the stern.',
  },
  {
    id: 'evergreen-starburst', maker: 'Evergreen', model: 'Starburst', catalogIds: ['evergreen-starburst'], match: /starburst|moisie|cumberland/i,
    lengthCm: 502.9, widthCm: 85.1, spec: { length: '16′6″', width: '33.5″' }, bow: { p: 2.5, q: 1.0 }, stern: { p: 2.5, q: 1.0 },
    thwarts: { bow: true, stern: 'mid' }, thwartNote: 'Owners mention a yoke and two thwarts; the Moisie (its successor) has barrel room between the yoke and the stern thwart. Bow thwart drawn behind the bow seat; not confirmed.',
    basis: 'Steve Scarborough’s Blue Hole Cumberland, built by Evergreen as the Starburst (and later by Nova Craft as the Moisie): 16′6″ by 33.5″, 4 to 4.5″ of rocker, 15.75″ deep, very round bottom. Narrower than the Canyon, with finer, less blunt ends.',
  },
];

export const hullById = (id?: string) => HULLS.find((h) => h.id === id);
/** The drawing for a catalogue model or a typed make and model, if there is one. */
export function hullFor(catalogId?: string, text?: string): Hull | undefined {
  if (catalogId) { const h = HULLS.find((x) => x.catalogIds.includes(catalogId)); if (h) return h; }
  if (text) {
    // Most specific first: "Pocket Canyon" before "Canyon", "Prospecteur 15/17" before 16.
    const order = ['esquif-pocket-canyon', 'esquif-prospecteur-15', 'esquif-prospecteur-17', ...HULLS.map((h) => h.id)];
    for (const id of order) { const h = hullById(id)!; if (h.match.test(text)) return h; }
  }
  return undefined;
}
export const hullName = (h: Hull) => `${h.maker} ${h.model}`;
/** "16′5″ × 35″ (500 × 89 cm)" */
export const hullSize = (h: Hull) => `${h.spec.length} × ${h.spec.width} (${Math.round(h.lengthCm)} × ${Math.round(h.widthCm)} cm)`;

/* ------------------------------------------------------------------------------------------------ */
/* The drawing                                                                                       */
/* ------------------------------------------------------------------------------------------------ */

export type PackZoneDef = { n: number; kind: 'bag' | 'large'; x: number; y: number; w: number; h: number };
export type HullDrawing = { svg: string; zones: PackZoneDef[]; x0: number; x1: number; halfMax: number; clip: string };

const S = 1.6;
const CX = 500, CY = 520;
const STYLE = '<style>.b-hullTop{fill:#f3f4f6;stroke:#1d2730;stroke-width:2.2}.b-gunwale{fill:#d4d9de;stroke:#1d2730;stroke-width:1.2}.b-centre{stroke:#5b6670;stroke-width:1.4;stroke-dasharray:4 5}.b-deck{fill:#cfd5db;stroke:#1d2730;stroke-width:1.4}.b-wood{fill:#e7dccb;stroke:#1d2730;stroke-width:1.5}.b-seat{fill:url(#cnyWeb);stroke:#1d2730;stroke-width:1.6}.b-bag{fill:#fff;stroke:#1d2730;stroke-width:1.6}.b-lace{fill:none;stroke:#1d2730;stroke-width:1.2}.b-pad{fill:#e9ecef;stroke:#1d2730;stroke-width:1.3}.b-strap{fill:none;stroke:#3f4a54;stroke-width:4.5;stroke-linecap:round;opacity:.85}.b-coil{fill:none;stroke:#8a6a3a;stroke-width:1.9;stroke-linejoin:round;stroke-linecap:round}.b-loop{fill:none;stroke:#3f4a54;stroke-width:2.6;stroke-linecap:round}.b-dring{fill:#fff;stroke:#1d2730;stroke-width:1.6}</style><defs><pattern id="cnyWeb" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0,3 H6 M3,0 V6" stroke="#5b6670" stroke-width=".7"/></pattern></defs>';
const f = (n: number) => (Math.round(n * 10) / 10).toString();

const cache = new Map<string, HullDrawing>();

/** Draws a hull from above, with its pack spaces fitted between the seats, thwarts and yoke. */
export function drawHull(h: Hull): HullDrawing {
  const hit = cache.get(h.id);
  if (hit) return hit;
  const half = (h.lengthCm * S) / 2;
  const xb = CX - half, xs = CX + half;
  const xw = CX + (h.widestAft || 0) * h.lengthCm * S;
  const B = (h.widthCm * S) / 2;
  /** Half the width of the hull at x, inset by `inset` units, with the stems pulled in by `endIn`. */
  const hwAt = (x: number, inset = 0, endIn = 0) => {
    const a = xb + endIn, b = xs - endIn;
    if (x <= a || x >= b) return 0;
    const e = x < xw ? h.bow : h.stern;
    const u = x < xw ? (xw - x) / (xw - a) : (x - xw) / (b - xw);
    return Math.max(0, (B - inset) * Math.pow(1 - Math.pow(Math.min(1, u), e.p), e.q));
  };
  const hw = (x: number) => hwAt(x);
  const hwIn = (x: number) => hwAt(x, 7, 10);
  // Points along a side, closer together near the stems where the curve turns fastest.
  const xsAlong = (a: number, b: number, n = 90) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * (1 - Math.cos((Math.PI * i) / n)) / 2);
  const outline = (fn: (x: number) => number, a: number, b: number) => {
    const xsTop = xsAlong(a, b);
    const top = xsTop.map((x) => `${f(x)},${f(CY - fn(x))}`);
    const bot = [...xsTop].reverse().map((x) => `${f(x)},${f(CY + fn(x))}`);
    return `M${top.join(' L')} L${bot.join(' L')} Z`;
  };
  const hull = outline(hw, xb, xs);
  const inner = outline(hwIn, xb + 10, xs - 10);

  // Stations. Seats sit where they do in the Canyon (bow seat 143.75 cm from the bow, stern seat
  // 131.25 cm from the stern), moved in a little on shorter hulls so the middle keeps its barrel room.
  const tuck = (500.4 - h.lengthCm) * 0.35;
  const bowSeat = xb + (143.75 - tuck) * S;
  const sternSeat = xs - (131.25 - tuck) * S;
  const tw = h.thwarts ?? { bow: true };
  const kneeStartAt = (seat: number) => seat - 50 - 17;
  const bowThwart = tw.bow ? bowSeat + 31 : undefined;
  const sternThwart = tw.stern == null ? undefined
    : tw.stern === 'mid' ? Math.min((CX + sternSeat) / 2, kneeStartAt(sternSeat) - 12)
    : Math.min(CX + tw.stern * S, kneeStartAt(sternSeat) - 12);
  const yoke = CX;
  const seatHalf = (x: number) => hw(x) - 3.7;
  const out: string[] = [STYLE];
  out.push(`<path class="b-hullTop" d="${hull}"/><line class="b-centre" x1="${f(xb)}" y1="${CY}" x2="${f(xs)}" y2="${CY}"/>`);
  // Carry handles near each end.
  for (const [x, dir] of [[xb + 41, 1], [xs - 41, -1]] as const) {
    void dir;
    const hh = hw(x) - 6.75;
    out.push(`<rect class="b-wood" x="${f(x - 3.5)}" y="${f(CY - hh)}" width="7" height="${f(hh * 2)}" rx="3"/>`);
  }
  // Float bags, laced in, each with two D-rings at its inner end.
  const bagHalf = (x: number) => Math.max(6, Math.min(hw(x) - 10, 40));
  const kneeC = (seat: number) => seat - 50;
  const bowBagIn = Math.min(xb + 135, kneeC(bowSeat) - 17 - 28);
  const sternBagIn = Math.max(xs - 135, sternSeat + 75);
  const bagPath = (tip: number, end: number) => {
    const dir = end > tip ? 1 : -1;
    const xsB: number[] = [];
    for (let x = tip; dir > 0 ? x < end - 0.5 : x > end + 0.5; x += 20 * dir) xsB.push(x);
    xsB.push(end);
    const top = xsB.map((x) => `${f(x)},${f(CY - bagHalf(x))}`);
    const bot = [...xsB].reverse().map((x) => `${f(x)},${f(CY + bagHalf(x))}`);
    const he = bagHalf(end);
    return `M${f(tip)},${CY} L${top.join(' L')} C${f(end + 14 * dir)},${f(CY - he)} ${f(end + 14 * dir)},${f(CY + he)} ${f(end)},${f(CY + he)} L${bot.join(' L')} Z`;
  };
  out.push(`<path class="b-bag" d="${bagPath(xb + 50, bowBagIn)}"/><path class="b-bag" d="${bagPath(xs - 50, sternBagIn)}"/>`);
  const ringBow = bowBagIn + 12, ringStern = sternBagIn - 12;
  const lace = (pts: number[], ring: number, connect: [number, number]) => {
    const ys = pts.map((x, k) => CY + (k % 2 === 0 ? -1 : 1) * (bagHalf(x) + 2));
    out.push(`<polyline class="b-lace" points="${pts.map((x, k) => `${f(x)},${f(ys[k])}`).join(' ')}"/>`);
    for (const k of connect) if (pts[k] != null) out.push(`<polyline class="b-lace" points="${f(pts[k])},${f(ys[k])} ${f(ring)},${f(CY + (ys[k] < CY ? -24 : 24))}"/>`);
  };
  const bowPts: number[] = []; for (let x = xb + 56; x <= bowBagIn - 7; x += 18) bowPts.push(x);
  lace(bowPts, ringBow, [bowPts.length - 1, bowPts.length - 2]);
  const sternPts: number[] = []; for (let x = sternBagIn + 6; x <= xs - 57; x += 18) sternPts.push(x);
  lace(sternPts, ringStern, [0, 1]);
  // Webbed seats, the thwart and the yoke.
  for (const sx of [bowSeat, sternSeat]) { const sh = seatHalf(sx); out.push(`<path class="b-seat" d="M${f(sx - 20)},${f(CY - sh)} H${f(sx + 20)} V${f(CY + sh)} H${f(sx - 20)} Z"/>`); }
  const yh = hw(yoke) - 7;
  out.push(`<path class="b-wood" d="M${yoke - 5},${f(CY - yh)} L${yoke - 5},${CY - 56} C${yoke - 5},${CY - 42} ${yoke - 13},${CY - 36} ${yoke - 13},${CY - 23} C${yoke - 13},${CY - 12} ${yoke - 7},${CY - 9} ${yoke - 7},${CY} C${yoke - 7},${CY + 9} ${yoke - 13},${CY + 12} ${yoke - 13},${CY + 23} C${yoke - 13},${CY + 36} ${yoke - 5},${CY + 42} ${yoke - 5},${CY + 56} L${yoke - 5},${f(CY + yh)} L${yoke + 5},${f(CY + yh)} L${yoke + 5},${CY + 56} C${yoke + 5},${CY + 32} ${yoke + 13},${CY + 24} ${yoke + 13},${CY} C${yoke + 13},${CY - 24} ${yoke + 5},${CY - 32} ${yoke + 5},${CY - 56} L${yoke + 5},${f(CY - yh)} Z"/>`);
  for (const t of [bowThwart, sternThwart]) {
    if (t == null) continue;
    const th = hw(t) - 6.9;
    out.push(`<rect class="b-wood" x="${f(t - 5)}" y="${f(CY - th)}" width="10" height="${f(th * 2)}" rx="2"/>`);
  }
  // Gunwales over everything inside, then the deck plates at the stems.
  out.push(`<path class="b-gunwale" d="${hull} ${inner}" fill-rule="evenodd"/>`);
  const deck = (end: number, dir: 1 | -1) => {
    const steps = [0, 10, 20, 32].map((d) => end + d * dir);
    const top = steps.map((x) => `${f(x)},${f(CY - hw(x))}`);
    const back = end + 33 * dir;
    const bot = [20, 10].map((d) => end + d * dir).map((x) => `${f(x)},${f(CY + hw(x))}`);
    return `M${top.join(' L')} C${f(end + 26 * dir)},${CY + 0.6} ${f(end + 26 * dir)},${CY - 0.6} ${f(back)},${f(CY + hw(back))} L${bot.join(' L')} L${f(end)},${CY} Z`;
  };
  out.push(`<path class="b-deck" d="${deck(xb, 1)}"/><path class="b-deck" d="${deck(xs, -1)}"/>`);
  // Knee pads and thigh straps, ahead of each seat (both paddlers face the bow, on the left).
  for (const sx of [bowSeat, sternSeat]) {
    const kc = kneeC(sx);
    const endY = seatHalf(sx) - 10.3;
    out.push(`<rect class="b-pad" x="${f(kc - 17)}" y="${CY - 36}" width="34" height="24" rx="2"/><rect class="b-pad" x="${f(kc - 17)}" y="${CY + 12}" width="34" height="24" rx="2"/>`);
    out.push(`<path class="b-strap" d="M${f(kc)},${CY - 4} C${f(kc + 12)},${CY - 28} ${f(kc + 18)},${f(CY - endY + 11)} ${f(kc + 28)},${f(CY - endY)}"/><path class="b-strap" d="M${f(kc)},${CY + 4} C${f(kc + 12)},${CY + 28} ${f(kc + 18)},${f(CY + endY - 11)} ${f(kc + 28)},${f(CY + endY)}"/>`);
  }
  for (const [x, y] of [[kneeC(bowSeat), 0], [kneeC(sternSeat), 0], [ringBow, -24], [ringBow, 24], [ringStern, -24], [ringStern, 24]]) out.push(`<circle class="b-dring" cx="${f(x)}" cy="${f(CY + y)}" r="3.6"/>`);
  // Painters: tied to the grab loop, coiled on top of the float bag.
  for (const [end, dir] of [[xb, 1], [xs, -1]] as const) {
    const c = end + 63 * dir;
    out.push(`<path class="b-coil" d="M${f(end - 21 * dir)},${CY + 5} C${f(end - 3 * dir)},${CY + 11} ${f(end + 28.3 * dir)},${CY + 9} ${f(end + 48.3 * dir)},${CY}"/>`);
    out.push(`<path class="b-coil" d="M${f(c)},${CY} m-15,0 a15,7.5 0 1,0 30,0 a15,7.5 0 1,0 -30,0 M${f(c)},${CY} m-12,0 a12,6 0 1,0 24,0 a12,6 0 1,0 -24,0 M${f(c)},${CY} m-8,0 a8,4.5 0 1,0 16,0 a8,4.5 0 1,0 -16,0"/>`);
    out.push(`<path class="b-loop" d="M${f(end + 1 * dir)},${CY - 3} C${f(end - 14 * dir)},${CY - 11} ${f(end - 25 * dir)},${CY - 7} ${f(end - 25 * dir)},${CY} C${f(end - 25 * dir)},${CY + 7} ${f(end - 14 * dir)},${CY + 11} ${f(end + 1 * dir)},${CY + 3}"/>`);
  }

  // Pack spaces, numbered bow to stern: 1 a boat bag behind the bow seat (or its thwart); 2-3 and 4-5
  // large spaces either side of the yoke (4-5 stop at a stern thwart); 6 a boat bag ahead of the stern
  // paddler's knees (behind a stern thwart when there is one); 7 a boat bag behind the stern seat.
  // On short hulls 6 is folded into 4-5 when there isn't room for both.
  const zones: PackZoneDef[] = [];
  const minHw = (a: number, b: number) => Math.min(hw(a), hw(b));
  const z1x = bowThwart != null ? bowThwart + 8 : bowSeat + 25;
  zones.push({ n: 1, kind: 'bag', x: z1x, y: CY - (minHw(z1x, z1x + 24) - 16), w: 24, h: 2 * (minHw(z1x, z1x + 24) - 16) });
  const l1a = z1x + 29, l1b = yoke - 17;
  const kneeStart = kneeStartAt(sternSeat);
  let l2b: number, six: boolean, z6a = 0;
  if (sternThwart != null) {
    l2b = sternThwart - 9;
    z6a = sternThwart + 9;
    six = kneeStart - 4 - z6a >= 14;
  } else {
    l2b = kneeStart - 32;
    six = l2b - (yoke + 17) >= 56;
    if (!six) l2b = kneeStart - 4;
    z6a = l2b + 6;
  }
  for (const [n, a, b] of [[2, l1a, l1b], [4, yoke + 17, l2b]] as const) {
    const top = minHw(a, b) - 10;
    zones.push({ n, kind: 'large', x: a, y: CY - top, w: b - a, h: top - 3 });
    zones.push({ n: n + 1, kind: 'large', x: a, y: CY + 3, w: b - a, h: top - 3 });
  }
  if (six) { const a = z6a, b = kneeStart - 4; const t = minHw(a, b) - 16; zones.push({ n: 6, kind: 'bag', x: a, y: CY - t, w: b - a, h: 2 * t }); }
  const z7a = sternSeat + 25, z7b = sternBagIn - 24;
  if (z7b - z7a >= 14) { const t = minHw(z7a, z7b) - 10; zones.push({ n: 7, kind: 'bag', x: z7a, y: CY - t, w: z7b - z7a, h: 2 * t }); }
  zones.sort((a, b) => a.n - b.n);

  const res: HullDrawing = { svg: out.join(''), zones, x0: xb, x1: xs, halfMax: B, clip: inner };
  cache.set(h.id, res);
  return res;
}
