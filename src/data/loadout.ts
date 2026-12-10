/**
 * Boat load-outs: where the paddlers sit and how the rest of the boat's space is used.
 * Positions are fractions of the boat's length from the stern (0) to the bow (1).
 */
export type LayoutKind = 'tandem' | 'soloInTandem' | 'solo' | 'kayak';
export type Station = { at: number; kind: 'seat' | 'yoke' | 'thwart'; label: string; seat?: 'bow' | 'stern' | 'solo' };
export type Zone = { id: string; label: string; from: number; to: number };

export const LAYOUTS: Record<LayoutKind, { label: string; stations: Station[]; zones: Zone[] }> = {
  tandem: {
    label: 'Tandem',
    stations: [
      { at: 0.13, kind: 'seat', label: 'Stern seat', seat: 'stern' },
      { at: 0.5, kind: 'yoke', label: 'Yoke' },
      { at: 0.8, kind: 'seat', label: 'Bow seat', seat: 'bow' },
    ],
    zones: [
      { id: 'sternEnd', label: 'Behind the stern seat', from: 0.03, to: 0.1 },
      { id: 'sternBay', label: 'Stern seat to yoke', from: 0.17, to: 0.48 },
      { id: 'bowBay', label: 'Yoke to bow seat', from: 0.52, to: 0.76 },
      { id: 'bowEnd', label: 'In front of the bow seat', from: 0.85, to: 0.97 },
    ],
  },
  soloInTandem: {
    label: 'Tandem paddled solo',
    stations: [
      { at: 0.13, kind: 'thwart', label: 'Stern seat (empty)' },
      { at: 0.42, kind: 'seat', label: 'My seat', seat: 'solo' },
      { at: 0.5, kind: 'yoke', label: 'Yoke' },
      { at: 0.8, kind: 'thwart', label: 'Front seat' },
    ],
    zones: [
      { id: 'behind', label: 'Behind my seat', from: 0.04, to: 0.37 },
      { id: 'yokeFront', label: 'Yoke to the front seat', from: 0.53, to: 0.77 },
      { id: 'front', label: 'In front of the front seat', from: 0.84, to: 0.97 },
    ],
  },
  solo: {
    label: 'Solo canoe',
    stations: [
      { at: 0.47, kind: 'seat', label: 'Solo seat', seat: 'solo' },
    ],
    zones: [
      { id: 'behind', label: 'Behind the seat', from: 0.05, to: 0.41 },
      { id: 'front', label: 'In front of the seat', from: 0.55, to: 0.96 },
    ],
  },
  kayak: {
    label: 'Kayak',
    stations: [{ at: 0.45, kind: 'seat', label: 'Cockpit', seat: 'solo' }],
    zones: [
      { id: 'stern', label: 'Stern hatch', from: 0.06, to: 0.34 },
      { id: 'bow', label: 'Bow', from: 0.6, to: 0.94 },
    ],
  },
};

/** Things that go in a boat, with their footprint seen from above (cm along the boat × across). */
export type ItemKind = 'barrel60' | 'barrel30' | 'pack' | 'foodpack' | 'daybag' | 'dog' | 'child' | 'water' | 'float' | 'paddle';
export const ITEMS: Record<ItemKind, { label: string; icon: string; len: number; wid: number; shape: 'circle' | 'rect' | 'oval' | 'float' | 'line' }> = {
  barrel60: { label: '60 L barrel', icon: '🛢️', len: 40, wid: 40, shape: 'circle' },
  barrel30: { label: '30 L barrel', icon: '🛢️', len: 32, wid: 32, shape: 'circle' },
  pack: { label: 'Canoe pack or dry bag', icon: '🎒', len: 60, wid: 38, shape: 'rect' },
  foodpack: { label: 'Food pack or cooler', icon: '🧺', len: 50, wid: 45, shape: 'rect' },
  daybag: { label: 'Day bag', icon: '👜', len: 35, wid: 25, shape: 'rect' },
  dog: { label: 'Dog', icon: '🐕', len: 85, wid: 35, shape: 'oval' },
  child: { label: 'Child', icon: '🧒', len: 60, wid: 40, shape: 'oval' },
  water: { label: 'Water jug', icon: '💧', len: 25, wid: 25, shape: 'circle' },
  float: { label: 'Float bag', icon: '🎈', len: 0, wid: 0, shape: 'float' },
  paddle: { label: 'Spare paddle (under the thwarts)', icon: '🏓', len: 0, wid: 0, shape: 'line' },
};

export type LoadItem = { kind: ItemKind; label?: string };
export type BoatLoad = { layout?: LayoutKind; template?: string; zones: Record<string, LoadItem[]> };

/** Example load-outs to start from and fill out. */
export const LOADOUTS: { id: string; name: string; layout: LayoutKind; note: string; zones: Record<string, ItemKind[]> }[] = [
  { id: 'tandem-trip', name: 'Tandem tripping', layout: 'tandem', note: 'Weight low and centred: the heavy barrel just behind the yoke, packs either side of it, a spare paddle under the thwarts.', zones: { sternBay: ['barrel60', 'pack'], bowBay: ['pack', 'barrel30'], sternEnd: ['paddle'] } },
  { id: 'tandem-ww', name: 'Tandem whitewater', layout: 'tandem', note: 'Float bags fill the ends so a swamped boat floats high; the load is tied in between the seats.', zones: { sternEnd: ['float'], sternBay: ['barrel60'], bowBay: ['pack'], bowEnd: ['float'] } },
  { id: 'solo-tandem-dog', name: 'Solo in a tandem, with a dog', layout: 'soloInTandem', note: 'A barrel behind my seat, the dog between the yoke and the front seat, and gear in front of the front seat (a Pocket Canyon paddled solo).', zones: { behind: ['barrel60'], yokeFront: ['dog'], front: ['pack'] } },
  { id: 'solo-ww', name: 'Solo whitewater canoe', layout: 'solo', note: 'Barrel behind the saddle, pack in front, float bag in the bow.', zones: { behind: ['barrel60'], front: ['pack', 'float'] } },
];

/** Hull half-width (cm) at a point along the boat, for a canoe drawn as two curves meeting at the ends. */
export const halfWidthAt = (W: number, f: number) => (W / 2) * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, f))), 0.55);

/**
 * Lay out a zone's items in rows across the boat. Returns each item's place and how much length
 * the zone needs, so the drawing can show what fits and what doesn't.
 */
export function packZone(z: Zone, items: LoadItem[], L: number, W: number) {
  const zl = (z.to - z.from) * L;
  const across = 2 * Math.min(halfWidthAt(W, z.from), halfWidthAt(W, z.to)) * 0.9;
  // A pack too long for a short space goes in crosswise if the boat is wide enough there.
  const solid = items.map((it, i) => ({ it, i, ...ITEMS[it.kind] })).filter((x) => x.len > 0)
    .map((x) => (x.shape === 'rect' && x.len > zl && x.wid <= zl && x.len <= across ? { ...x, len: x.wid, wid: x.len } : x));
  const rows: { items: typeof solid; len: number; wid: number }[] = [];
  for (const x of solid) {
    const r = rows[rows.length - 1];
    if (r && r.wid + x.wid <= across) { r.items.push(x); r.len = Math.max(r.len, x.len); r.wid += x.wid; }
    else rows.push({ items: [x], len: x.len, wid: x.wid });
  }
  const used = rows.reduce((s, r) => s + r.len, 0);
  // Fill from the seat side of the zone outwards; centre the rows across the boat.
  const placed: { i: number; kind: ItemKind; label?: string; x: number; y: number; len: number; wid: number }[] = [];
  let pos = z.from * L + Math.max(0, (zl - used) / 2);
  for (const r of rows) {
    let y = -r.wid / 2;
    for (const x of r.items) { placed.push({ i: x.i, kind: x.it.kind, label: x.it.label, x: pos + (r.len - x.len) / 2, y, len: x.len, wid: x.wid }); y += x.wid; }
    pos += r.len;
  }
  return { placed, used, length: zl, over: Math.max(0, used - zl) };
}
