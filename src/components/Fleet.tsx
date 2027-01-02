import { useEffect, useMemo, useRef, useState } from 'react';
import { RepairDialog, type RepairDraft } from './RepairEdit';
import { EditIcon } from './ui';
import { Choice, Field, Q, YesNo } from './itin';
import { interiorLitres, type Outfit } from './BoatSchematic';
import { CANOES } from '../data/canoes';
import type { BoatKind, CatalogBoat } from '../data/canoeTypes';
import { myProfileId, profileStore, type FleetBoat, type Profile } from '../lib/profile';
import { authOn, callSheet, getStore, knownTrips, uid } from '../lib/store';
import { account } from '../lib/auth';
import { hullFor, hullName, hullSize } from '../data/hulls';
import { Dialog } from './m3';
import { safeUrl } from '../lib/safe';
import { GearCarousel, LEND_TO, photosOf } from '../profile/GearLibrary';

export const KINDS: BoatKind[] = ['Tandem canoe', 'Solo canoe', 'Kayak'];
export const COLOUR_OPTIONS = ['Red', 'Orange', 'Yellow', 'Blue', 'Green', 'Other'];
export const OUTFIT_CHECKLIST = ['Grab Handles', 'Floatation Cage', 'Kneeling Pads', 'Thigh straps', 'Skid plates'];
/*
 * Outfitting in three lists (v0.155): what suits either way of paddling, then what's for tandem and
 * what's for solo. The stored words stay the older ones (the boat drawings look for them); OUTFIT_LABEL
 * is how they read.
 */
export const OUTFIT_GENERAL = ['Grab Handles', 'Floatation Cage', 'Skid plates'];
export const OUTFIT_TANDEM = ['Kneeling Pads', 'Thigh straps'];
export const OUTFIT_SOLO = ['Kneeling Pads', 'Thigh straps', 'Saddle', 'Foot braces'];
export const OUTFIT_LABEL: Record<string, string> = { 'Grab Handles': 'Grab handles', 'Floatation Cage': 'Flotation cages', 'Skid plates': 'Skid plates', 'Kneeling Pads': 'Kneeling pads', 'Thigh straps': 'Thigh straps', Saddle: 'Saddle', 'Foot braces': 'Foot braces' };
const eqi = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** The general outfitting; older boats had it ticked inside the tandem or solo list. */
export const generalOf = (b: FleetBoat) => b.outfitGeneral ?? OUTFIT_GENERAL.filter((g) => [...(b.outfitTandem || []), ...(b.outfitSolo || [])].some((x) => eqi(x, g)));
export const tandemOf = (b: FleetBoat) => (b.outfitTandem || []).filter((x) => !OUTFIT_GENERAL.some((g) => eqi(g, x)));
export const soloOf = (b: FleetBoat) => (b.outfitSolo || []).filter((x) => !OUTFIT_GENERAL.some((g) => eqi(g, x)));
export const CONDITIONS = [
  'New or practically new.',
  'Slightly used with superficial damage.',
  'Some damage and deeper gouges, but no creases.',
  'Some creases and weak spots.',
  'My boat has seen some things.',
  "I can't believe it floats.",
];
export const OUTFITTING_URL = 'https://www.splitrockoutdoors.ca/handbook/canoe-outfitting';
const OTHER = '__other';

export const catalogOf = (b: FleetBoat) => CANOES.find((c) => c.id === b.catalogId);
export const kindOf = (b: FleetBoat) => (b.kind || b.type || 'Tandem canoe') as BoatKind;
export const modelName = (b: FleetBoat) => b.model || catalogOf(b)?.model || b.kind || 'boat';
/** The maker as typed or picked; the "another maker" placeholder is never shown. */
export const makerName = (b: FleetBoat) => { const m = b.maker && b.maker !== OTHER ? b.maker : catalogOf(b)?.maker || ''; return m.trim(); };
/** "Evergreen Starburst": maker and hull model (v0.46). */
export const makeModel = (b: FleetBoat) => { const mk = makerName(b); const md = modelName(b); return mk && !md.toLowerCase().startsWith(mk.toLowerCase()) ? `${mk} ${md}` : md; };
/** The boat's colour as a word for its name, e.g. "Green" (v0.81). */
export const colourWord = (b: FleetBoat) => { const c = (b.colour === 'Other' ? b.colourOther : b.colour) || ''; return c.trim() ? c.trim().charAt(0).toUpperCase() + c.trim().slice(1) : ''; };
/** "Green Esquif Canyon": colour, maker and model, so look-alike boats can be told apart (v0.81). */
export const colourModel = (b: FleetBoat) => [colourWord(b), makeModel(b)].filter(Boolean).join(' ');
/** "Tim's Green Evergreen Starburst", "SRO's Green Esquif Canyon", or "Tim and Bill's …" for a co-owned boat (v0.77). */
export const defaultBoatName = (owner: string, b: FleetBoat) => {
  if (b.club) return `${b.club}'s ${colourModel(b)}`;
  const names = b.owners && b.owners.length > 1 ? b.owners.map((o) => o.name.split(' ')[0]) : [owner.split(' ')[0]];
  const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `${who}'s ${colourModel(b)}`;
};
export const boatTitle = (owner: string, b: FleetBoat) => b.name || defaultBoatName(owner, b);
/** On a whitewater trip, a boat outfitted only for solo paddling is a solo boat. */
export const tripKind = (b: FleetBoat): BoatKind => {
  const k = kindOf(b);
  if (k === 'Tandem canoe' && b.outfitted === 'yes' && b.outfitFor?.length === 1 && b.outfitFor[0] === 'solo') return 'Solo canoe';
  return k;
};
/** Whitewater or flat water: the maker's stated use, else the owner's answer, else Kevlar/aramid counts as flat water. Undefined means not known yet. */
export function boatWater(b: FleetBoat): 'whitewater' | 'flatwater' | undefined {
  const c = catalogOf(b);
  if (c?.paddling) return c.paddling;
  if (b.water) return b.water;
  if (b.material && /kevlar|aramid/i.test(b.material)) return 'flatwater';
  return undefined;
}
/** Flat water boats can't go on whitewater trips. Whitewater boats can go on either. */
export const okForTrip = (b: FleetBoat, tripPaddling?: string) => !(tripPaddling !== 'Flat Water' && boatWater(b) === 'flatwater');
export const outfitOf = (b: FleetBoat): Outfit => (b.outfitted === 'yes' ? { tandem: [...generalOf(b), ...(b.outfitFor?.includes('tandem') ? tandemOf(b) : [])], solo: [...generalOf(b), ...(b.outfitFor?.includes('solo') ? soloOf(b) : [])] } : {});
export function boatSummary(b: FleetBoat) {
  const c = catalogOf(b);
  const bits = [
    makeModel(b),
    boatWater(b) === 'whitewater' ? 'whitewater boat' : boatWater(b) === 'flatwater' ? 'flat water boat' : '',
    b.material,
    b.colour === 'Other' ? b.colourOther : b.colour?.toLowerCase(),
    boatWater(b) === 'flatwater' ? '' : b.outfitted === 'yes' ? `outfitted for ${(b.outfitFor || []).join(' and ') || '?'}` : b.outfitted === 'no' ? 'not outfitted' : b.outfitted === 'unsure' ? 'outfitting unsure' : '',
    b.condition ? `condition: ${b.condition.replace(/\.$/, '').toLowerCase()}` : '',
  ];
  return bits.filter(Boolean).join(' · ');
}

/* ---------- Co-owned boats (v0.77) ---------- */

/** Paddlers this device knows (from trip crews and the profiles it holds) who could co-own a boat. */
export function coOwnerCandidates(selfPid: string): { pid: string; name: string }[] {
  const out = new Map<string, string>();
  for (const t of knownTrips()) {
    try {
      for (const x of getStore(t.id).list<{ profileId?: string; name?: string; placeholder?: boolean }>('person')) {
        if (x.profileId && x.name && !x.placeholder && x.profileId !== selfPid) out.set(x.profileId, x.name);
      }
    } catch { /* trip not on this device */ }
  }
  try {
    for (const x of profileStore().list<Profile & { id: string }>('profile')) if (x.id !== selfPid && x.name && !out.has(x.id)) out.set(x.id, x.name);
  } catch { /* no profiles */ }
  return [...out].map(([pid, name]) => ({ pid, name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Sends a co-owned boat (or a change to its owners) to the Sheet. */
export async function shareBoat(b: FleetBoat, owners: { pid: string; name: string }[]) {
  if (!authOn || !account()) return false;
  const { sharedAt, ...boat } = b;
  void sharedAt;
  try { await callSheet({ action: 'boatShare', boat: { ...boat, owners }, owners }); return true; } catch (e) { window.dispatchEvent(new CustomEvent('srtp:shareError', { detail: String((e as Error).message || e) })); return false; }
}

/**
 * Brings in boats other owners have shared with this paddler, and their changes; drops a boat when
 * this paddler has been taken off its owners. Runs when the profile is open.
 */
export function useSharedBoats(pid: string, p: Profile, set: (x: Partial<Profile>) => void) {
  const latest = useRef(p);
  latest.current = p;
  useEffect(() => {
    if (!authOn || !account() || !pid || pid !== myProfileId()) return;
    let gone = false;
    callSheet({ action: 'boatShares' }).then((j) => {
      if (gone) return;
      const shares = (j.shares || []) as { boat: FleetBoat; owners: { pid: string; name: string }[]; at: string }[];
      const fleet = [...(latest.current.fleet || [])];
      let changed = false;
      for (const sh of shares) {
        const i = fleet.findIndex((x) => x.id === sh.boat.id);
        const next = { ...sh.boat, owners: sh.owners, sharedAt: sh.at };
        if (i < 0) { fleet.push(next); changed = true; }
        else if (!fleet[i].sharedAt || sh.at > fleet[i].sharedAt!) { fleet[i] = next; changed = true; }
      }
      const kept = fleet.filter((x) => !(x.sharedAt && !shares.some((sh) => sh.boat.id === x.id)));
      if (kept.length !== fleet.length) changed = true;
      if (changed) set({ fleet: kept });
    }).catch(() => { /* offline: try again next time */ });
    return () => { gone = true; };
  }, [pid]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Saving, adding and removing boats in My boats. Co-owned and club boats send their changes to the
 * other owners a moment later; "willing to lend" keeps the older Lending list in step.
 */
export function useFleetSave(p: Profile, set: (x: Partial<Profile>) => void) {
  const fleet = p.fleet || [];
  const timers = useRef<Record<string, number>>({});
  const latest = useRef(p);
  latest.current = p;
  const save = (id: string, x: Partial<FleetBoat>) => {
    const p = latest.current;
    const next = (p.fleet || []).map((b) => (b.id === id ? { ...b, ...x } : b));
    const lendBoats = 'lend' in x ? (x.lend === 'yes' ? [...new Set([...(p.lendBoats || []), id])] : (p.lendBoats || []).filter((y) => y !== id)) : undefined;
    latest.current = { ...p, fleet: next };
    set({ fleet: next, fleetStep: 'started', ...(lendBoats ? { lendBoats } : {}) });
    const b = next.find((y) => y.id === id);
    if (b && ((b.owners?.length || 0) > 1 || b.club || 'owners' in x || 'club' in x)) {
      window.clearTimeout(timers.current[id]);
      timers.current[id] = window.setTimeout(() => { shareBoat(b, b.owners || []); }, 1200);
    }
  };
  const add = (b: Partial<FleetBoat> = {}) => { const id = uid(); const next = [...(latest.current.fleet || []), { ...b, id }]; latest.current = { ...latest.current, fleet: next }; set({ fleet: next, fleetStep: 'started' }); return id; };
  const remove = (b: FleetBoat) => {
    if (b.club) shareBoat({ ...b, club: undefined }, []);
    else if ((b.owners?.length || 0) > 1) { const me = myProfileId(); shareBoat(b, (b.owners || []).filter((o) => o.pid !== me)); }
    const next = (latest.current.fleet || []).filter((x) => x.id !== b.id);
    latest.current = { ...latest.current, fleet: next };
    set({ fleet: next });
  };
  return { fleet, save, add, remove };
}

/** My fleet: the boats you own, each with its own boat profile. */
export function MyFleet({ p, set }: { p: Profile; set: (x: Partial<Profile>) => void }) {
  const fleet = p.fleet || [];
  const [open, setOpen] = useState<string | null>(null);
  const timers = useRef<Record<string, number>>({});
  const save = (id: string, x: Partial<FleetBoat>) => {
    const next = (p.fleet || []).map((b) => (b.id === id ? { ...b, ...x } : b));
    // v0.131: "willing to lend" also keeps the profile's Lending list in step.
    const lendBoats = 'lend' in x ? (x.lend === 'yes' ? [...new Set([...(p.lendBoats || []), id])] : (p.lendBoats || []).filter((y) => y !== id)) : undefined;
    set({ fleet: next, fleetStep: 'started', ...(lendBoats ? { lendBoats } : {}) });
    // A co-owned boat's changes go to the other owners too (a moment later, so typing isn't sent letter by letter).
    const b = next.find((y) => y.id === id);
    if (b && ((b.owners?.length || 0) > 1 || b.club || 'owners' in x || 'club' in x)) {
      window.clearTimeout(timers.current[id]);
      timers.current[id] = window.setTimeout(() => { shareBoat(b, b.owners || []); }, 1200);
    }
  };
  const add = () => { const id = uid(); set({ fleet: [...fleet, { id }], fleetStep: 'started' }); setOpen(id); };
  const remove = (b: FleetBoat) => {
    // A club boat comes out of every member's fleet; leaving a co-owned boat takes you off its owners.
    if (b.club) shareBoat({ ...b, club: undefined }, []);
    else if ((b.owners?.length || 0) > 1) { const me = myProfileId(); shareBoat(b, (b.owners || []).filter((o) => o.pid !== me)); }
    set({ fleet: fleet.filter((x) => x.id !== b.id) });
  };
  return (
    <section className="card">
      <h2>My fleet</h2>
      <p className="muted small">Your boats, including ones you own with someone else. On a trip you pick which one you're bringing, and can offer the others to borrow.</p>
      {fleet.map((b) => (
        <div key={b.id} className={'fleetboat' + (open === b.id ? ' open' : '')}>
          <button className="travelhead" onClick={() => setOpen(open === b.id ? null : b.id)}>
            <strong>{b.kind ? boatTitle(p.name, b) : 'New boat'}</strong>
            <span className="muted small">{boatSummary(b)}</span>
            <span className="muted">{open === b.id ? '▾' : '▸'}</span>
          </button>
          {open === b.id && <BoatForm owner={p.name} b={b} save={(x) => save(b.id, x)} remove={() => remove(b)} />}
        </div>
      ))}
      <button className="primary" onClick={add}>+ Add a boat</button>
      <ShareError />
      {!fleet.length && <p className="muted small">No boats? That's fine, leave this empty.</p>}
    </section>
  );
}

/** Co-owners of a boat: shown as chips, with a picker for adding someone. */
export function CoOwners({ owner, b, save }: { owner: string; b: FleetBoat; save: (x: Partial<FleetBoat>) => void }) {
  const me = myProfileId();
  const owners = b.owners && b.owners.length ? b.owners : [{ pid: me, name: owner }];
  const others = owners.filter((o) => o.pid !== me);
  const pool = coOwnerCandidates(me).filter((c) => !owners.some((o) => o.pid === c.pid));
  const setOwners = (list: { pid: string; name: string }[]) => save({ owners: list.length > 1 ? list : undefined, ...(list.length > 1 ? {} : { sharedAt: undefined }) });
  if (b.club) {
    return (
      <Q label="Co-owners">
        <div className="chips"><span className="chip on">{b.club === 'SRO' ? 'SRO: Split Rock Outdoors' : b.club}
          <button type="button" className="ghost small" aria-label="No longer an SRO boat" onClick={() => save({ club: undefined, sharedAt: undefined })}>✕</button></span></div>
        <p className="muted small">An SRO boat is in every SRO member's My boats (Tim, Jacob and Stefan), and trips call it "SRO's {makeModel(b)}".</p>
      </Q>
    );
  }
  return (
    <Q label="Co-owners" hint="A co-owner gets this boat in their own My boats too, and either of you can update it. An SRO boat goes in every SRO member's fleet.">
      {others.length > 0 && (
        <div className="chips">
          {others.map((o) => (
            <span key={o.pid} className="chip on">{o.name}
              <button type="button" className="ghost small" aria-label={`Remove ${o.name} as a co-owner`} onClick={() => setOwners(owners.filter((x) => x.pid !== o.pid))}>✕</button>
            </span>
          ))}
        </div>
      )}
      <div className="row wrap">
        <select aria-label="Add a co-owner" value="" onChange={(e) => { if (e.target.value === 'club:SRO') { save({ club: 'SRO', owners: undefined }); return; } const c = pool.find((x) => x.pid === e.target.value); if (c) setOwners([...owners.filter((o) => o.pid !== me), { pid: me, name: owner }, c].sort((x, y) => (x.pid === me ? -1 : y.pid === me ? 1 : 0))); }}>
          <option value="">+ Add a co-owner…</option>
          {others.length === 0 && <option value="club:SRO">SRO (Split Rock Outdoors club boat)</option>}
          {pool.map((c) => <option key={c.pid} value={c.pid}>{c.name}</option>)}
        </select>
      </div>
      {!authOn && others.length > 0 && <p className="muted small">Co-owners get the boat once sign-in is on.</p>}
      {pool.length === 0 && <p className="muted small">Other co-owners are picked from paddlers on your trips.</p>}
    </Q>
  );
}

/** Shows why a shared boat couldn't be saved (for example, only SRO members can make an SRO boat). */
export function ShareError() {
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const on = (e: Event) => setMsg((e as CustomEvent<string>).detail);
    window.addEventListener('srtp:shareError', on);
    return () => window.removeEventListener('srtp:shareError', on);
  }, []);
  return msg ? <p className="warn small">Couldn't share that boat: {msg}</p> : null;
}

/* ---------- Boat details (v0.77) ---------- */

/** v0.198: each repair keeps where it's stored (kind and record on that trip), so it can be changed from here. */
type TripRepair = { id: string; text: string; done?: boolean; by?: string; doer?: string; doerId?: string; kind: string; rec: string };
type TripUse = { trip: string; tripId: string; bringing: boolean; repairs: TripRepair[]; inspected?: string; recs: { kind: string; id: string }[]; people: { value: string; label: string }[] };
/** Where this boat is planned on trips this device knows, with any repairs listed there. */
export function boatOnTrips(b: FleetBoat): TripUse[] {
  const out: TripUse[] = [];
  for (const t of knownTrips()) {
    try {
      const st = getStore(t.id);
      const recs = [...st.list<Record<string, any>>('boatAns').map((r): Record<string, any> => ({ ...r, _kind: 'boatAns' })), ...st.list<Record<string, any>>('boat').map((r): Record<string, any> => ({ ...r, _kind: 'boat' }))].filter((r) => r.fleetBoatId === b.id);
      const lent = b.lend === 'yes' && st.list<Record<string, any>>('boatAns').some((r) => (r.lend || []).includes(b.id));
      if (!recs.length && !lent) continue;
      const nameOf = (id?: string) => (id ? st.get<{ name?: string }>('person', id)?.name || '' : '');
      out.push({
        trip: t.name || 'A trip', tripId: t.id, bringing: recs.some((r) => r.bringing === 'yes'), inspected: recs.find((r) => r.inspected)?.inspected,
        repairs: recs.flatMap((r) => (r.needRepairs === 'yes' ? (r.repairs || []).map((x: any) => ({ ...x, kind: r._kind, rec: r.id })) : [])).map((x: any) => ({ id: x.id, text: x.text, done: x.done, by: x.by, doer: nameOf(x.doer), doerId: x.doer, kind: x.kind, rec: x.rec })),
        recs: recs.map((r) => ({ kind: r._kind, id: r.id })),
        people: st.list<{ name?: string }>('person').map((x) => ({ value: x.id, label: x.name || '' })),
      });
    } catch { /* trip not on this device */ }
  }
  return out;
}

/** Changes a boat's repairs on one trip (v0.198). `fn` gets the current list and returns the new one. */
export function editTripRepairs(tripId: string, kind: string, recId: string, fn: (list: any[]) => any[]) {
  const st = getStore(tripId);
  const cur = st.get<Record<string, any>>(kind, recId) || {};
  const next = fn(cur.repairs || []);
  st.put(kind, recId, { ...cur, repairs: next, needRepairs: next.length ? 'yes' : 'no' });
}

export const yn = (v?: string) => (v === 'yes' ? 'Yes' : v === 'no' ? 'No' : '—');
/** Everything about one boat, for reading: tapping a boat in the profile's My boats card opens this. */
/** Who a boat can be lent to (v0.167). Boats ticked "willing to lend" before this count as core members. */
export const boatLendTo = (b: FleetBoat): FleetBoat['lendTo'] => b.lendTo || (b.lend === 'yes' ? 'core' : undefined);

export function BoatDetails({ owner, b, onClose, onEdit }: { owner: string; b: FleetBoat; onClose: () => void; onEdit?: () => void }) {
  const cat = catalogOf(b);
  const hull = hullFor(b.catalogId, makeModel(b));
  const water = boatWater(b);
  const [ver, setVer] = useState(0); // re-read the trips after a change here
  const uses = useMemo(() => boatOnTrips(b), [b, ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = uses.flatMap((u) => u.repairs.filter((r) => !r.done).map((r) => ({ ...r, trip: u.trip, tripId: u.tripId })));
  const done = uses.flatMap((u) => u.repairs.filter((r) => r.done).map((r) => ({ ...r, trip: u.trip, tripId: u.tripId })));
  // v0.198: the owner can add, change, tick off and delete repairs from here (they're kept on each trip).
  const canFix = !!onEdit;
  const [rep, setRep] = useState<(RepairDraft & { place?: string; tripId?: string; kind?: string; rec?: string }) | null>(null);
  const homes = uses.filter((u) => u.recs.length);
  const saveRep = (d: RepairDraft, place?: string) => {
    if (rep?.id && rep.tripId && rep.kind && rep.rec) {
      editTripRepairs(rep.tripId, rep.kind, rep.rec, (l) => l.map((x) => (x.id === rep.id ? { ...x, ...d, id: x.id } : x)));
    } else {
      const u = homes.find((x) => x.tripId === place);
      if (!u) return;
      const where = u.recs[0];
      editTripRepairs(u.tripId, where.kind, where.id, (l) => [...l, { ...d, id: uid() }]);
    }
    setRep(null); setVer((v) => v + 1);
  };
  const delRep = () => {
    if (rep?.id && rep.tripId && rep.kind && rep.rec) editTripRepairs(rep.tripId, rep.kind, rep.rec, (l) => l.filter((x) => x.id !== rep.id));
    setRep(null); setVer((v) => v + 1);
  };
  const tick = (r: TripRepair & { tripId: string }) => { editTripRepairs(r.tripId, r.kind, r.rec, (l) => l.map((x) => (x.id === r.id ? { ...x, done: !x.done } : x))); setVer((v) => v + 1); };
  const editOf = (r: TripRepair & { tripId: string }) => setRep({ id: r.id, text: r.text, doer: r.doerId, by: r.by, done: r.done, tripId: r.tripId, kind: r.kind, rec: r.rec, place: r.tripId });
  const others = (b.owners || []).filter((o) => o.pid !== myProfileId());
  const lab = (l: string[]) => l.map((x) => OUTFIT_LABEL[x] || x).join(', ');
  const outfit = b.outfitted === 'yes' ? [generalOf(b).length ? lab(generalOf(b)) : '', tandemOf(b).length ? `Tandem: ${lab(tandemOf(b))}` : '', soloOf(b).length ? `Solo: ${lab(soloOf(b))}` : ''].filter(Boolean) : [];
  return (
    <Dialog open closeX wide onClose={onClose} title={boatTitle(owner, b)} supporting={[kindOf(b), water === 'whitewater' ? 'whitewater boat' : water === 'flatwater' ? 'flat water boat' : ''].filter(Boolean).join(' · ')}
      footer={<><span className="spacer" />{onEdit && <button type="button" className="outlined" onClick={onEdit}>Edit</button>}<button type="button" className="filled" onClick={onClose}>Done</button></>}>
      <div className="boatdetails">
        {/* v0.166: on wider screens the picture takes the left half, the main facts sit beside it, and
            the rest runs full width underneath. */}
        <div className={'bd-top' + (photosOf(b).length ? ' has-pic' : '')}>
        {photosOf(b).length > 0 && <div className="bd-pic"><GearCarousel photos={photosOf(b)} name={boatTitle(owner, b)} /></div>}
        <dl className="ps-dl">
          <dt>Make and model</dt><dd>{makeModel(b) || '—'}{b.material ? ` · ${b.material}` : ''}</dd>
          {(hull || cat?.lengthCm) && <><dt>Size</dt><dd>{hull ? hullSize(hull) : `${Math.round(cat!.lengthCm!)} × ${Math.round(cat!.widthCm || 0)} cm`}</dd></>}
          {hull && <><dt>Boat plan drawing</dt><dd>{hullName(hull)}</dd></>}
          <dt>Colour</dt><dd>{(b.colour === 'Other' ? b.colourOther : b.colour) || '—'}</dd>
          {b.club && <><dt>Owned by</dt><dd>{b.club === 'SRO' ? 'SRO (Split Rock Outdoors)' : b.club}</dd></>}
          {!b.club && others.length > 0 && <><dt>Co-owned with</dt><dd>{others.map((o) => o.name).join(', ')}</dd></>}
          <dt>Condition</dt><dd>{b.condition || '—'}</dd>
        </dl>
        </div>
        <dl className="ps-dl">
          {water !== 'flatwater' && kindOf(b) !== 'Kayak' && <><dt>Outfitted</dt><dd>{b.outfitted === 'yes' ? outfit.join('; ') || 'Yes' : b.outfitted === 'no' ? (b.planOutfit === 'yes' ? 'No, planned' : 'No') : b.outfitted === 'unsure' ? 'Not sure' : '—'}</dd></>}
          {water !== 'flatwater' && <><dt>Float bags</dt><dd>{yn(b.dedFloatBags)}</dd><dt>Thigh straps</dt><dd>{yn(b.dedThighStraps)}</dd></>}
          <dt>Painters</dt><dd>{yn(b.dedPainters)}</dd>
          <dt>Bailer and sponge</dt><dd>{yn(b.dedBailer)}</dd>
          <dt>Spray deck</dt><dd>{yn(b.sprayDeck)}</dd>
          <dt>Lending</dt><dd>{LEND_TO.find(([k]) => k === boatLendTo(b))?.[1] || 'Not for lending'}</dd>
        </dl>
        <h3 className="bd-h">Notes</h3>
        {b.notes?.trim() ? <p className="prewrap bd-notes">{b.notes.trim()}</p> : <p className="muted small">No notes.</p>}
        <div className="bd-h-row"><h3 className="bd-h">Repairs</h3>{canFix && homes.length > 0 && <button type="button" className="outlined small" onClick={() => setRep({ text: '', place: homes.length === 1 ? homes[0].tripId : '' })}>+ Add a repair</button>}</div>
        {canFix && (open.length || done.length) ? (
          <ul className="bd-repairs bd-repairs-edit">
            {b.outfitted === 'no' && b.planOutfit === 'yes' && <li className="warn">Outfit the canoe <span className="muted small">(planned)</span></li>}
            {[...open, ...done].map((r) => (
              <li key={r.tripId + r.id} className="bd-rep">
                <label className="check"><input type="checkbox" checked={!!r.done} onChange={() => tick(r)} />
                  <span className={r.done ? 'done' : ''}>{r.text || 'A repair'}<span className="muted small">{[r.doer && ` · ${r.doer}`, r.by && ` · by ${r.by}`, ` · ${r.trip}`].filter(Boolean).join('')}</span></span>
                </label>
                <button type="button" className="icon-btn sm" aria-label="Edit this repair" title="Edit" onClick={() => editOf(r)}><EditIcon /></button>
              </li>
            ))}
          </ul>
        ) : open.length || done.length || b.planOutfit === 'yes' ? (
          <ul className="bd-repairs">
            {b.outfitted === 'no' && b.planOutfit === 'yes' && <li className="warn">Outfit the canoe <span className="muted small">(planned)</span></li>}
            {open.map((r, i) => <li key={'o' + i}><span className="tag warn">To do</span> {r.text || 'A repair'}<span className="muted small">{[r.doer && ` · ${r.doer}`, r.by && ` · by ${r.by}`, ` · ${r.trip}`].filter(Boolean).join('')}</span></li>)}
            {done.map((r, i) => <li key={'d' + i}><span className="tag ok">Done</span> {r.text || 'A repair'}<span className="muted small"> · {r.trip}</span></li>)}
          </ul>
        ) : <p className="muted small">{canFix && !homes.length ? 'No repairs listed. Repairs are kept per trip: once this boat is on a trip, you can add them here.' : 'No repairs listed on any of your trips.'}</p>}
        {canFix && (
          <RepairDialog open={!!rep} initial={rep || { text: '' }} onClose={() => setRep(null)} onSave={saveRep} onDelete={delRep}
            places={rep?.id ? undefined : homes.map((u) => ({ value: u.tripId, label: u.trip }))} placeLabel="For which trip"
            people={(place) => homes.find((u) => u.tripId === place)?.people || []} />
        )}
        <h3 className="bd-h">Trips</h3>
        {uses.length ? (
          <ul className="bd-trips">{uses.map((u) => <li key={u.tripId}><a href={`#/trip/${u.tripId}/boats`} onClick={onClose}>{u.trip}</a> <span className="muted small">· {u.bringing ? 'coming on this trip' : 'offered to borrow'}{u.inspected ? ` · ${u.inspected === 'yes' ? 'inspected' : 'not inspected yet'}` : ''}</span></li>)}</ul>
        ) : <p className="muted small">Not planned on any trip yet.</p>}
      </div>
    </Dialog>
  );
}

/** The profile's My boats card: one row per boat; tap a boat for its details. */
export function FleetList({ p, owner, onEdit }: { p: Profile; owner: boolean; onEdit?: () => void }) {
  const [open, setOpen] = useState<FleetBoat | null>(null);
  const fleet = p.fleet || [];
  if (!fleet.length) return <>{<p className="muted">{owner ? 'Not filled in yet.' : 'Not shared.'}</p>}{owner && onEdit && <button type="button" className="text-btn small" onClick={onEdit}>+ Add a boat</button>}</>;
  return (
    <>
      <ul className="ps-list fleetlist">
        {fleet.map((b) => {
          const others = (b.owners || []).filter((o) => o.pid !== myProfileId());
          return (
            <li key={b.id}>
              <button type="button" className="fleetlist-row" onClick={() => setOpen(b)}>
                <span>{boatTitle(p.name, b)}{!b.club && others.length > 0 && <span className="muted small"> · with {others.map((o) => o.name.split(' ')[0]).join(', ')}</span>}</span>
                <span aria-hidden="true" className="muted">›</span>
              </button>
            </li>
          );
        })}
      </ul>
      {owner && onEdit && <button type="button" className="text-btn small fleetlist-add" onClick={onEdit}>+ Add a boat</button>}
      {open && <BoatDetails owner={p.name} b={open} onClose={() => setOpen(null)} onEdit={owner && onEdit ? () => { setOpen(null); onEdit(); } : undefined} />}
    </>
  );
}

function BoatForm({ owner, b, save, remove }: { owner: string; b: FleetBoat; save: (x: Partial<FleetBoat>) => void; remove: () => void }) {
  const kind = b.kind as BoatKind | undefined;
  const list = kind ? CANOES.filter((c) => c.kinds.includes(kind)) : [];
  const makers = [...new Set(list.map((c) => c.maker))].sort();
  const models = list.filter((c) => c.maker === b.maker);
  const cat = catalogOf(b);
  // A typed maker, or a listed maker with a model that isn't listed (e.g. a Dagger Legend), v0.46.
  const makerCustom = b.maker === OTHER || (!!b.maker && !makers.includes(b.maker));
  const custom = makerCustom || b.catalogId === OTHER;
  const isCanoe = kind !== 'Kayak';
  const noun = isCanoe ? 'canoe' : 'kayak';
  const toggle = (l: string[] | undefined, v: string) => ((l || []).includes(v) ? (l || []).filter((x) => x !== v) : [...(l || []), v]);
  const weight = cat?.materials.find((m) => m.name === b.material);
  const water = boatWater(b);
  const flat = water === 'flatwater';

  return (
    <div className="travelbody">
      <Q label="Which kind of boat do you want to add?">
        <Choice value={b.kind} options={KINDS} onChange={(v) => save({ kind: v, maker: undefined, catalogId: undefined, model: undefined, material: undefined })} />
      </Q>
      {kind && (
        <Q label="Make, model and material">
          <div className="row wrap">
            <select aria-label="Manufacturer" value={makerCustom ? OTHER : b.maker || ''} onChange={(e) => save({ maker: e.target.value || undefined, catalogId: undefined, model: undefined, material: undefined })}>
              <option value="">Manufacturer…</option>
              {makers.map((m) => <option key={m}>{m}</option>)}
              <option value={OTHER}>Another maker (type it)</option>
            </select>
            {b.maker && !makerCustom && (
              <select aria-label="Model" value={b.catalogId || ''} onChange={(e) => { const c = CANOES.find((x) => x.id === e.target.value); save({ catalogId: e.target.value || undefined, model: c?.model, material: c?.materials.length === 1 ? c.materials[0].name : undefined }); }}>
                <option value="">Model…</option>
                {models.map((c) => <option key={c.id} value={c.id}>{c.model}</option>)}
                <option value={OTHER}>Not listed (type it)</option>
              </select>
            )}
            {cat && <MaterialPick b={b} cat={cat} save={save} />}
          </div>
          {custom && (
            <div className="row wrap">
              {makerCustom && <Field value={b.maker === OTHER ? '' : b.maker} placeholder="Maker, e.g. Dagger" onSave={(maker) => save({ maker: maker.trim() || OTHER })} />}
              <Field value={b.model} placeholder="Model, e.g. Legend" onSave={(model) => save({ model: model.trim() || undefined })} />
              <MaterialPick b={b} save={save} />
            </div>
          )}
          {cat && (
            <p className="muted small">
              {cat.use}{weight?.weight ? ` · ${b.material}: ${weight.weight}` : ''}{cat.capacity ? ` · Capacity ${cat.capacity}` : ''}{interiorLitres(cat) ? ` · Interior about ${interiorLitres(cat)} L` : ''}
              {cat.url && <> · <a href={safeUrl(cat.url)} target="_blank" rel="noreferrer">Maker's page</a></>}
              {cat.note && <><br />Note: {cat.note}</>}
            </p>
          )}
        </Q>
      )}

      {kind && (b.catalogId || custom) && (cat?.paddling ? (
        <p className={'tag ' + (flat ? '' : 'ok')}>{flat ? 'Flat water boat: for flat water trips only.' : 'Whitewater boat: can go on whitewater and flat water trips.'}</p>
      ) : (
        <Q label="Is this boat built for whitewater or flat water?" hint="Go by what the maker says it's for. Not sure? Kevlar and other ultralight builds count as flat water. Flat water boats can't be planned on whitewater trips.">
          <Choice value={b.water === 'whitewater' ? 'Whitewater' : b.water === 'flatwater' ? 'Flat water' : ''} options={['Whitewater', 'Flat water']} onChange={(v) => save({ water: v === 'Whitewater' ? 'whitewater' : v === 'Flat water' ? 'flatwater' : undefined })} />
          {!b.water && flat && <p className="muted small">Counted as flat water for now because it's Kevlar or aramid.</p>}
        </Q>
      ))}


      {kind && (
        <>
          <Q label={`What colour is your ${noun}?`}>
            <Choice value={b.colour} options={COLOUR_OPTIONS} onChange={(colour) => save({ colour })} />
            {b.colour === 'Other' && <Field value={b.colourOther} placeholder="Colour, e.g. white, grey, camo, purple" onSave={(colourOther) => save({ colourOther })} />}
          </Q>

          {isCanoe && !flat && (
            <>
              {/* v0.108.5: no "Is your canoe outfitted?" first; the outfitting questions answer it. */}
              <Q label="Are you outfitted for tandem or solo paddling, or both?" hint="Choose one or both, or Not outfitted.">
                <div className="chips">
                  {(['tandem', 'solo'] as const).map((x) => <button key={x} className={'chip' + (b.outfitFor?.includes(x) ? ' on' : '')} onClick={() => { const outfitFor = toggle(b.outfitFor, x) as FleetBoat['outfitFor']; save({ outfitFor, outfitted: outfitFor?.length ? 'yes' : undefined }); }}>{x === 'tandem' ? 'Tandem' : 'Solo'}</button>)}
                  <button className={'chip' + (b.outfitted === 'no' ? ' on' : '')} onClick={() => save(b.outfitted === 'no' ? { outfitted: undefined } : { outfitted: 'no', outfitFor: [] })}>Not outfitted</button>
                </div>
                {b.outfitFor?.includes('solo') && kind === 'Tandem canoe' && <p className="muted small">Solo in a tandem canoe usually means turning it around and kneeling just behind centre, facing what is normally the stern.</p>}
                <p className="small muted">Not sure what counts? Read about <a href={OUTFITTING_URL} target="_blank" rel="noreferrer">canoe outfitting in the Split Rock Handbook</a>.</p>
              </Q>
              {b.outfitted === 'no' && (
                <div className="indent">
                  <Q label="Do you plan to outfit your canoe?"><YesNo value={b.planOutfit} onChange={(planOutfit) => save({ planOutfit })} /></Q>
                  {b.planOutfit === 'yes' && <p className="muted small">Added to your repairs to complete.</p>}
                </div>
              )}
              {!!b.outfitFor?.length && (
                <div className="indent">
              {b.outfitFor?.includes('tandem') && (
                    <Q label="Tandem outfitting checklist" hint="Check all that apply.">
                      <Checks options={OUTFIT_CHECKLIST} value={b.outfitTandem} onChange={(outfitTandem) => save({ outfitTandem })} />
                    </Q>
                  )}
                  {b.outfitFor?.includes('solo') && (
                    <Q label="Solo outfitting checklist" hint="Check all that apply.">
                      <Checks options={OUTFIT_CHECKLIST} value={b.outfitSolo} onChange={(outfitSolo) => save({ outfitSolo })} />
                    </Q>
                  )}
                </div>
              )}
            </>
          )}

          <div className="qgroup">
            {!flat && <Q label="Do you have dedicated float bags for this boat?"><YesNo value={b.dedFloatBags} onChange={(dedFloatBags) => save({ dedFloatBags })} /></Q>}
            {!flat && <Q label="Do you have dedicated thigh straps for this boat?"><YesNo value={b.dedThighStraps} onChange={(dedThighStraps) => save({ dedThighStraps })} /></Q>}
            <Q label="Do you have dedicated painters for this boat?"><YesNo value={b.dedPainters} onChange={(dedPainters) => save({ dedPainters })} /></Q>
            <Q label="Do you have a dedicated bailer and sponge for this boat?"><YesNo value={b.dedBailer} onChange={(dedBailer) => save({ dedBailer })} /></Q>
            <p className="muted small">*Note: if you have one set of these items that you use for different boats, answer "No", as this will help us determine the gear needed to outfit your boat.</p>
          </div>

          <Q label="Do you have a spray deck for this boat?"><YesNo value={b.sprayDeck} onChange={(sprayDeck) => save({ sprayDeck })} /></Q>

          {!b.club && <Q label="Are you willing to lend this boat to other paddlers?" hint="Only boats you're willing to lend can be offered to borrow on a trip."><YesNo value={b.lend} onChange={(lend) => save({ lend })} /></Q>}

          <Q label="How would you rate your boat's condition?">
            <div className="radios">
              {CONDITIONS.map((c) => <label key={c} className={'radio' + (b.condition === c ? ' on' : '')}><input type="radio" checked={b.condition === c} onChange={() => save({ condition: c })} /> <span>{c}</span></label>)}
            </div>
          </Q>

          <CoOwners owner={owner} b={b} save={save} />

          <Q label="Boat profile name" hint="Shown on trips. Change it if you like.">
            <Field value={b.name || defaultBoatName(owner, b)} onSave={(name) => save({ name: name.trim() && name.trim() !== defaultBoatName(owner, b) ? name.trim() : undefined })} />
          </Q>
          <div className="boatprofile small">
            <strong>{boatTitle(owner, b)}</strong>: {boatSummary(b) || 'fill in the questions above'}
            {kind === 'Tandem canoe' && tripKind(b) === 'Solo canoe' && <div className="muted">Outfitted for solo only, so on whitewater trips it's planned as a solo boat.</div>}
          </div>
        </>
      )}
      <button className="danger small" onClick={() => confirm((b.owners?.length || 0) > 1 ? 'Remove this boat from your fleet? The other owners keep it.' : 'Remove this boat from your fleet?') && remove()}>Remove boat</button>
    </div>
  );
}

/**
 * Material (v0.80.2): the maker's current materials, plus Royalex and Royalex Lite, which aren't
 * made any more but are in many older boats, plus anything else typed in.
 */
/** Always offered (v0.156: plus fibreglass and Kevlar), on top of whatever the maker lists. */
const LEGACY_MATERIALS = ['Royalex', 'Royalex Lite', 'Fibreglass', 'Kevlar'];
const MAT_OTHER = '__othermat';
export function MaterialPick({ b, cat, save }: { b: FleetBoat; cat?: CatalogBoat; save: (x: Partial<FleetBoat>) => void }) {
  const listed = (cat?.materials || []).map((m) => ({ name: m.name, note: m.weight }));
  // v0.108.5: one Royalex and one Royalex Lite, however the maker's list spells them.
  const key = (n: string) => n.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z]/g, '');
  const seen = new Set<string>();
  for (let k = listed.length - 1; k >= 0; k--) { const kk = key(listed[k].name); if (seen.has(kk)) listed.splice(k, 1); else seen.add(kk); }
  for (const n of LEGACY_MATERIALS) if (!seen.has(key(n))) listed.push({ name: n, note: '' });
  const known = !b.material || listed.some((m) => m.name === b.material);
  const [typing, setTyping] = useState(!known);
  return (
    <>
      <select aria-label="Material" value={typing ? MAT_OTHER : b.material || ''} onChange={(e) => { if (e.target.value === MAT_OTHER) { setTyping(true); return; } setTyping(false); save({ material: e.target.value || undefined }); }}>
        <option value="">Material…</option>
        {listed.map((m) => <option key={m.name} value={m.name}>{m.name}{m.note ? ` (${m.note})` : ''}</option>)}
        <option value={MAT_OTHER}>Something else (type it)</option>
      </select>
      {typing && <Field value={b.material} placeholder="Material" onSave={(material) => save({ material: material.trim() || undefined })} />}
    </>
  );
}

export function Checks({ options, value, onChange }: { options: string[]; value?: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="checklist">
      {options.map((o) => (
        <label key={o} className="check"><input type="checkbox" checked={!!value?.includes(o)} onChange={() => onChange(value?.includes(o) ? value.filter((x) => x !== o) : [...(value || []), o])} /> {o}</label>
      ))}
    </div>
  );
}

/**
 * A trip member's boats (v0.41): their profile's My fleet when this device has it, so a boat added
 * there shows up on the trip straight away; otherwise the copy kept on the trip.
 */
/**
 * v0.205.17: another paddler's copy of a shared or SRO boat can be out of date (their device only picks
 * up changes when they open their own profile), so it can miss photos, lending and newer boats. For
 * someone else's boats, use this device's own copy of any boat shared with them, and add shared boats
 * they co-own that their copy doesn't have yet.
 */
export function withSharedBoats(fleet: FleetBoat[], pid?: string): FleetBoat[] {
  const me = myProfileId();
  if (!pid || pid === me) return fleet;
  let mine: FleetBoat[] = [];
  try { mine = (me ? profileStore().get<Profile>('profile', me)?.fleet : undefined) || []; } catch { mine = []; }
  const sharedMine = mine.filter((b) => b.club || (b.owners?.length || 0) > 1);
  if (!sharedMine.length) return fleet;
  const newer = (a: FleetBoat, b: FleetBoat) => !b.sharedAt || !a.sharedAt || a.sharedAt >= b.sharedAt;
  const out = fleet.map((b) => {
    const m = sharedMine.find((x) => x.id === b.id);
    if (!m || !newer(m, b)) return b;
    const { sharedAt, ...rest } = m;
    void sharedAt;
    return { ...rest, hidden: b.hidden, sharedAt: b.sharedAt };
  });
  for (const m of sharedMine) {
    if (out.some((b) => b.id === m.id) || !(m.owners || []).some((o) => o.pid === pid)) continue;
    const { sharedAt, ...rest } = m;
    void sharedAt;
    out.push(rest);
  }
  return out;
}

export function fleetFor(person?: { profileId?: string; fleet?: FleetBoat[] }): FleetBoat[] {
  const pid = person?.profileId;
  let prof: Profile | undefined;
  try { prof = pid ? profileStore().get<Profile>('profile', pid) : undefined; } catch { prof = undefined; }
  // v0.131: boats ticked in the profile's older Lending list count as "willing to lend".
  const fromProfile = (prof?.fleet || []).map((b) => (!b.lend && prof?.lendBoats?.includes(b.id) ? { ...b, lend: 'yes' as const } : b));
  const onTrip = person?.fleet || [];
  // Profile first, then anything only the trip copy has.
  return withSharedBoats([...fromProfile, ...onTrip.filter((b) => !fromProfile.some((x) => x.id === b.id))], pid);
}
