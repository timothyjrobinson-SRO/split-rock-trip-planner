import { useState } from 'react';
import { Choice, Field, Q, YesNo } from './itin';
import { interiorLitres, type Outfit } from './BoatSchematic';
import { CANOES } from '../data/canoes';
import type { BoatKind, CatalogBoat } from '../data/canoeTypes';
import { profileStore, type FleetBoat, type Profile } from '../lib/profile';
import { uid } from '../lib/store';
import { safeUrl } from '../lib/safe';

export const KINDS: BoatKind[] = ['Tandem canoe', 'Solo canoe', 'Kayak'];
export const COLOUR_OPTIONS = ['Red', 'Orange', 'Yellow', 'Blue', 'Green', 'Other'];
export const OUTFIT_CHECKLIST = ['Grab Handles', 'Floatation Cage', 'Kneeling Pads', 'Thigh straps', 'Skid plates'];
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
export const defaultBoatName = (owner: string, b: FleetBoat) => `${owner.split(' ')[0]}'s ${makeModel(b)}`;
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
export const outfitOf = (b: FleetBoat): Outfit => (b.outfitted === 'yes' ? { tandem: b.outfitFor?.includes('tandem') ? b.outfitTandem : [], solo: b.outfitFor?.includes('solo') ? b.outfitSolo : [] } : {});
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

/** My fleet: the boats you own, each with its own boat profile. */
export function MyFleet({ p, set }: { p: Profile; set: (x: Partial<Profile>) => void }) {
  const fleet = p.fleet || [];
  const [open, setOpen] = useState<string | null>(null);
  const save = (id: string, x: Partial<FleetBoat>) => set({ fleet: (p.fleet || []).map((b) => (b.id === id ? { ...b, ...x } : b)), fleetStep: 'started' });
  const add = () => { const id = uid(); set({ fleet: [...fleet, { id }], fleetStep: 'started' }); setOpen(id); };
  return (
    <section className="card">
      <h2>My fleet</h2>
      <p className="muted small">Your boats. On a trip you pick which one you're bringing, and can offer the others to borrow.</p>
      {fleet.map((b) => (
        <div key={b.id} className={'fleetboat' + (open === b.id ? ' open' : '')}>
          <button className="travelhead" onClick={() => setOpen(open === b.id ? null : b.id)}>
            <strong>{b.kind ? boatTitle(p.name, b) : 'New boat'}</strong>
            <span className="muted small">{boatSummary(b)}</span>
            <span className="muted">{open === b.id ? '▾' : '▸'}</span>
          </button>
          {open === b.id && <BoatForm owner={p.name} b={b} save={(x) => save(b.id, x)} remove={() => set({ fleet: fleet.filter((x) => x.id !== b.id) })} />}
        </div>
      ))}
      <button className="primary" onClick={add}>+ Add a boat</button>
      {!fleet.length && <p className="muted small">No boats? That's fine, leave this empty.</p>}
    </section>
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
            {cat && cat.materials.length > 1 && (
              <select value={b.material || ''} onChange={(e) => save({ material: e.target.value || undefined })}>
                <option value="">Material…</option>
                {cat.materials.map((m) => <option key={m.name} value={m.name}>{m.name}{m.weight ? ` (${m.weight})` : ''}</option>)}
              </select>
            )}
            {cat && cat.materials.length === 0 && <Field value={b.material} placeholder="Material (not listed by the maker)" onSave={(material) => save({ material })} />}
          </div>
          {custom && (
            <div className="row wrap">
              {makerCustom && <Field value={b.maker === OTHER ? '' : b.maker} placeholder="Maker, e.g. Dagger" onSave={(maker) => save({ maker: maker.trim() || OTHER })} />}
              <Field value={b.model} placeholder="Model, e.g. Legend" onSave={(model) => save({ model: model.trim() || undefined })} />
              <Field value={b.material} placeholder="Material" onSave={(material) => save({ material })} />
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
              <Q label="Is your canoe outfitted?">
                <Choice value={b.outfitted === 'yes' ? 'Yes' : b.outfitted === 'no' ? 'No' : b.outfitted === 'unsure' ? 'Unsure' : ''} options={['Yes', 'No', 'Unsure']} onChange={(v) => save({ outfitted: (v.toLowerCase() || undefined) as FleetBoat['outfitted'] })} />
                {b.outfitted === 'unsure' && <p className="small">Not sure what counts? Read about <a href={OUTFITTING_URL} target="_blank" rel="noreferrer">canoe outfitting in the Split Rock Handbook</a>.</p>}
              </Q>
              {b.outfitted === 'no' && (
                <div className="indent">
                  <Q label="Do you plan to outfit your canoe?"><YesNo value={b.planOutfit} onChange={(planOutfit) => save({ planOutfit })} /></Q>
                  {b.planOutfit === 'yes' && <p className="muted small">Added to your repairs to complete.</p>}
                </div>
              )}
              {b.outfitted === 'yes' && (
                <div className="indent">
                  <Q label="Are you outfitted for tandem or solo paddling, or both?" hint="Choose one or both.">
                    <div className="chips">
                      {(['tandem', 'solo'] as const).map((x) => <button key={x} className={'chip' + (b.outfitFor?.includes(x) ? ' on' : '')} onClick={() => save({ outfitFor: toggle(b.outfitFor, x) as FleetBoat['outfitFor'] })}>{x === 'tandem' ? 'Tandem' : 'Solo'}</button>)}
                    </div>
                    {b.outfitFor?.includes('solo') && kind === 'Tandem canoe' && <p className="muted small">Solo in a tandem canoe usually means turning it around and kneeling just behind centre, facing what is normally the stern.</p>}
                  </Q>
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

          <Q label="How would you rate your boat's condition?">
            <div className="radios">
              {CONDITIONS.map((c) => <label key={c} className={'radio' + (b.condition === c ? ' on' : '')}><input type="radio" checked={b.condition === c} onChange={() => save({ condition: c })} /> <span>{c}</span></label>)}
            </div>
          </Q>

          <Q label="Boat profile name" hint="Shown on trips. Change it if you like.">
            <Field value={b.name || defaultBoatName(owner, b)} onSave={(name) => save({ name: name.trim() && name.trim() !== defaultBoatName(owner, b) ? name.trim() : undefined })} />
          </Q>
          <div className="boatprofile small">
            <strong>{boatTitle(owner, b)}</strong>: {boatSummary(b) || 'fill in the questions above'}
            {kind === 'Tandem canoe' && tripKind(b) === 'Solo canoe' && <div className="muted">Outfitted for solo only, so on whitewater trips it's planned as a solo boat.</div>}
          </div>
        </>
      )}
      <button className="danger small" onClick={() => confirm('Remove this boat from your fleet?') && remove()}>Remove boat</button>
    </div>
  );
}

function Checks({ options, value, onChange }: { options: string[]; value?: string[]; onChange: (v: string[]) => void }) {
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
export function fleetFor(person?: { profileId?: string; fleet?: FleetBoat[] }): FleetBoat[] {
  const pid = person?.profileId;
  let prof: Profile | undefined;
  try { prof = pid ? profileStore().get<Profile>('profile', pid) : undefined; } catch { prof = undefined; }
  const fromProfile = prof?.fleet || [];
  const onTrip = person?.fleet || [];
  // Profile first, then anything only the trip copy has.
  return [...fromProfile, ...onTrip.filter((b) => !fromProfile.some((x) => x.id === b.id))];
}
