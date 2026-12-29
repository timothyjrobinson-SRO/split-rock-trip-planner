/**
 * My boats (v0.153), rebuilt in the gear library's style: one card per boat with a picture (or a
 * plain canoe drawing when there's none), tap a card for everything about it, and an editor that's
 * an ordinary form rather than a run of questions. It replaces the older question-by-question
 * "My fleet". The boats themselves are still the profile's `fleet`, so trips, co-owners, lending and
 * the gear library all keep working from the same data.
 */
import { useEffect, useRef, useState } from 'react';
import type { FleetBoat, Profile } from '../lib/profile';
import { CANOES } from '../data/canoes';
import { Dialog } from '../components/m3';
import { BoatGlyph } from '../components/VehicleLoad';
import {
  BoatDetails, OUTFIT_GENERAL, OUTFIT_LABEL, OUTFIT_SOLO, OUTFIT_TANDEM, generalOf, soloOf, tandemOf, COLOUR_OPTIONS, CONDITIONS, CoOwners, KINDS, MaterialPick, ShareError,
  boatTitle, boatWater, catalogOf, defaultBoatName, kindOf, makeModel, tripKind, useFleetSave, useSharedBoats,
  boatLendTo,
} from '../components/Fleet';
import { GearImg, LEND_TO, PhotoField, photosOf, saveGearPhoto } from './GearLibrary';
import { myProfileId } from '../lib/profile';
import type { BoatKind } from '../data/canoeTypes';

const OTHER = '__other';
const PlusIcon = () => <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" /></svg>;

/** The boat's picture, or the plain canoe drawing (no paddler) as a stand-in. */
function BoatPic({ b, className }: { b: FleetBoat; className: string }) {
  return b.photo
    ? <GearImg className={className} src={b.photo} alt="" />
    : <span className={className + ' bl-noimg'} aria-hidden="true"><BoatGlyph kind={kindOf(b)} width={150} /></span>;
}

export function BoatList({ p, set, page, readOnly }: { p: Profile; set: (x: Partial<Profile>) => void; page?: boolean;
  /** Someone else's boats (v0.157): browse only. */
  readOnly?: boolean;
}) {
  const { fleet, save, add, remove } = useFleetSave(p, set);
  useSharedBoats(readOnly ? '' : myProfileId(), p, set);
  const [show, setShow] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  // Arriving from a boat's details elsewhere (the gear library, the profile) opens its editor.
  useEffect(() => {
    if (readOnly) return;
    const id = sessionStorage.getItem('srtp:editBoat');
    if (id) { sessionStorage.removeItem('srtp:editBoat'); if (fleet.some((b) => b.id === id)) setEdit(id); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const newBoat = () => setEdit(add());
  // On its own page the floating + sits in the corner and the feedback button moves up (as in the gear library).
  useEffect(() => { if (!page || readOnly) return; document.body.classList.add('gl-onpage'); return () => document.body.classList.remove('gl-onpage'); }, [page]);
  const shown = fleet.find((b) => b.id === show);
  const editing = fleet.find((b) => b.id === edit);
  return (
    <div className="bl">
      {!readOnly && (
        <div className="bl-bar">
          <button type="button" className={'filled small' + (page ? ' gl-addbtn' : '')} onClick={newBoat}>+ Add a boat</button>
        </div>
      )}
      {fleet.some((b) => !(readOnly && b.hidden)) ? (
        <ul className="bl-cards">
          {fleet.filter((b) => !(readOnly && b.hidden)).map((b) => {
            const water = boatWater(b);
            const others = (b.owners || []).filter((o) => o.pid !== myProfileId());
            return (
              <li key={b.id}>
                <button type="button" className="bl-card" onClick={() => (b.kind || readOnly ? setShow(b.id) : setEdit(b.id))}>
                  <BoatPic b={b} className="bl-img" />
                  <span className="bl-text">
                    <strong>{b.kind ? boatTitle(p.name, b) : 'New boat (not filled in)'}</strong>
                    <span className="muted small">{[b.kind && kindOf(b), makeModel(b) !== kindOf(b) && makeModel(b)].filter(Boolean).join(' · ')}</span>
                    <span className="bl-tags">
                      {water && <span className="tag">{water === 'whitewater' ? 'Whitewater' : 'Flat water'}</span>}
                      {boatLendTo(b) && <span className="tag">Lends to {boatLendTo(b) === 'guests' ? 'members and guests' : 'core members'}</span>}
                      {b.club && <span className="tag bl-club">{b.club} boat</span>}
                      {b.hidden && !readOnly && <span className="tag">Hidden from others</span>}
                      {!b.club && others.length > 0 && <span className="tag">With {others.map((o) => o.name.split(' ')[0]).join(', ')}</span>}
                    </span>
                    {/* v0.168: the boat's notes on its card. */}
                    {b.notes?.trim() && <span className="bl-notes"><span className="bl-notes-h">Notes</span><span className="bl-notes-t">{b.notes.trim()}</span></span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className="ask-help">{readOnly ? 'No boats listed yet.' : 'No boats yet. Add the boats you own, including ones you share with someone, so trips can plan who brings what.'}</p>}
      <ShareError />
      {page && !readOnly && <button type="button" className="fab gl-fab" aria-label="Add a boat" title="Add a boat" onClick={newBoat}><PlusIcon /></button>}
      {shown && <BoatDetails owner={p.name} b={shown} onClose={() => setShow(null)} onEdit={readOnly ? undefined : () => { setShow(null); setEdit(shown.id); }} />}
      {editing && !readOnly && (
        <BoatEditor owner={p.name} b={editing} save={(x) => save(editing.id, x)}
          onRemove={() => { if (confirm((editing.owners?.length || 0) > 1 ? 'Remove this boat from your boats? The other owners keep it.' : 'Remove this boat from your boats?')) { remove(editing); setEdit(null); } }}
          onClose={() => { if (!editing.kind && !editing.maker && !editing.photo) remove(editing); setEdit(null); }} />
      )}
    </div>
  );
}

/** Everything about one boat, as a plain form. Changes save as they're made. */
function BoatEditor({ owner, b, save, onRemove, onClose }: { owner: string; b: FleetBoat; save: (x: Partial<FleetBoat>) => void; onRemove: () => void; onClose: () => void }) {
  const kind = b.kind as BoatKind | undefined;
  const list = kind ? CANOES.filter((c) => c.kinds.includes(kind)) : [];
  const makers = [...new Set(list.map((c) => c.maker))].sort();
  const models = list.filter((c) => c.maker === b.maker);
  const cat = catalogOf(b);
  const makerCustom = b.maker === OTHER || (!!b.maker && !makers.includes(b.maker));
  const custom = makerCustom || b.catalogId === OTHER;
  const isCanoe = kind !== 'Kayak';
  const flat = boatWater(b) === 'flatwater';
  const weight = cat?.materials.find((m) => m.name === b.material);
  const ynBox = (v: FleetBoat['dedPainters'], key: keyof FleetBoat, label: string) => (
    <label className="check"><input type="checkbox" checked={v === 'yes'} onChange={(e) => save({ [key]: e.target.checked ? 'yes' : 'no' } as Partial<FleetBoat>)} /> {label}</label>
  );
  // Photos are saved one by one as they upload, so each update starts from the newest list.
  const latest = useRef(b);
  latest.current = b;
  /** Any tick counts as outfitted; ticks under Tandem or Solo say which way (used to plan the boat on trips). */
  const setOutfit = (x: { general?: string[]; tandem?: string[]; solo?: string[] }) => {
    const general = x.general ?? generalOf(b);
    const outfitTandem = x.tandem ?? tandemOf(b);
    const outfitSolo = x.solo ?? soloOf(b);
    const outfitFor = [...(outfitTandem.length ? ['tandem' as const] : []), ...(outfitSolo.length ? ['solo' as const] : [])];
    const any = general.length + outfitTandem.length + outfitSolo.length > 0;
    save({ outfitGeneral: general, outfitTandem, outfitSolo, outfitFor, outfitted: any ? 'yes' : b.planOutfit === 'yes' ? 'no' : undefined });
  };
  const [nameDraft, setNameDraft] = useState(b.name || '');
  const [notes, setNotes] = useState(b.notes || '');
  return (
    <Dialog open wide closeX onClose={onClose} title={b.kind ? `Edit ${boatTitle(owner, b)}` : 'Add a boat'}
      footer={<><button type="button" className="text-btn danger" onClick={onRemove}>Remove boat</button><span className="spacer" /><button type="button" className="filled" onClick={onClose}>Done</button></>}>
      <div className="bl-form">
        <section className="bl-sec">
          <h3>The boat</h3>
          <div className="field"><span className="field-label">Type</span>
            <div className="seg bl-seg" role="group" aria-label="Type of boat">
              {KINDS.map((k) => <button key={k} type="button" className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => save({ kind: k, maker: undefined, catalogId: undefined, model: undefined, material: undefined })}>{k}</button>)}
            </div>
          </div>
          {kind && (
            <>
              <div className="bl-grid">
                <label className="field"><span className="field-label">Manufacturer</span>
                  <select value={makerCustom ? OTHER : b.maker || ''} onChange={(e) => save({ maker: e.target.value || undefined, catalogId: undefined, model: undefined, material: undefined })}>
                    <option value="">Choose…</option>
                    {makers.map((m) => <option key={m}>{m}</option>)}
                    <option value={OTHER}>Another maker (type it)</option>
                  </select>
                </label>
                {makerCustom ? (
                  <label className="field"><span className="field-label">Maker's name</span>
                    <input defaultValue={b.maker === OTHER ? '' : b.maker} placeholder="e.g. Dagger" onBlur={(e) => save({ maker: e.target.value.trim() || OTHER })} />
                  </label>
                ) : b.maker ? (
                  <label className="field"><span className="field-label">Model</span>
                    <select value={b.catalogId || ''} onChange={(e) => { const c = CANOES.find((x) => x.id === e.target.value); save({ catalogId: e.target.value || undefined, model: c?.model, material: c?.materials.length === 1 ? c.materials[0].name : undefined }); }}>
                      <option value="">Choose…</option>
                      {models.map((c) => <option key={c.id} value={c.id}>{c.model}</option>)}
                      <option value={OTHER}>Not listed (type it)</option>
                    </select>
                  </label>
                ) : null}
                {custom && (
                  <label className="field"><span className="field-label">Model name</span>
                    <input defaultValue={b.model} placeholder="e.g. Legend" onBlur={(e) => save({ model: e.target.value.trim() || undefined })} />
                  </label>
                )}
                {(cat || custom) && <label className="field bl-mat"><span className="field-label">Material</span><MaterialPick b={b} cat={cat} save={save} /></label>}
              </div>
              <div className="bl-grid">
                <label className="field"><span className="field-label">Built for</span>
                  {cat?.paddling
                    ? <input readOnly value={flat ? 'Flat water' : 'Whitewater'} title="From the maker's listing" />
                    : (
                      <select value={b.water || ''} onChange={(e) => save({ water: (e.target.value || undefined) as FleetBoat['water'] })}>
                        <option value="">Not sure{flat ? ' (counted as flat water: Kevlar or aramid)' : ''}</option>
                        <option value="whitewater">Whitewater</option>
                        <option value="flatwater">Flat water</option>
                      </select>
                    )}
                </label>
                <label className="field"><span className="field-label">Colour</span>
                  <select value={b.colour || ''} onChange={(e) => save({ colour: e.target.value || undefined })}>
                    <option value="">Choose…</option>
                    {COLOUR_OPTIONS.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                {b.colour === 'Other' && (
                  <label className="field"><span className="field-label">Which colour</span>
                    <input defaultValue={b.colourOther} placeholder="e.g. white, camo" onBlur={(e) => save({ colourOther: e.target.value.trim() || undefined })} />
                  </label>
                )}
                <label className="field bl-wide"><span className="field-label">Condition</span>
                  <select value={b.condition || ''} onChange={(e) => save({ condition: e.target.value || undefined })}>
                    <option value="">Choose…</option>
                    {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label className="field bl-wide"><span className="field-label">Name on trips</span>
                  <input value={nameDraft} placeholder={defaultBoatName(owner, b)} maxLength={60} onChange={(e) => setNameDraft(e.target.value)}
                    onBlur={() => save({ name: nameDraft.trim() && nameDraft.trim() !== defaultBoatName(owner, b) ? nameDraft.trim() : undefined })} />
                </label>
              </div>
              {flat && !b.water && !cat?.paddling && <p className="muted small">Flat water boats can't be planned on whitewater trips.</p>}
            </>
          )}
        </section>

        <section className="bl-sec">
          <PhotoField photos={photosOf(b)} upload={saveGearPhoto} acceptPaste
            onChange={(fn) => { const l = fn(photosOf(latest.current)); const x = { photo: l[0], morePhotos: l.length > 1 ? l.slice(1) : undefined }; latest.current = { ...latest.current, ...x }; save(x); }} />
        </section>

        {kind && isCanoe && !flat && (
          <section className="bl-sec bl-outfit">
            <OutfitList title="Outfitting" options={OUTFIT_GENERAL} value={generalOf(b)} onChange={(l) => setOutfit({ general: l })} />
            <OutfitList title="Tandem outfitting" options={OUTFIT_TANDEM} value={tandemOf(b)} onChange={(l) => setOutfit({ tandem: l })} />
            <OutfitList title="Solo outfitting" options={OUTFIT_SOLO} value={soloOf(b)} onChange={(l) => setOutfit({ solo: l })} />
            {b.outfitted !== 'yes' && <label className="check"><input type="checkbox" checked={b.planOutfit === 'yes'} onChange={(e) => save({ planOutfit: e.target.checked ? 'yes' : 'no', outfitted: 'no' })} /> Not outfitted yet, but I plan to (added to its repairs)</label>}
            {kind === 'Tandem canoe' && tripKind(b) === 'Solo canoe' && <p className="muted small">Outfitted for solo only, so whitewater trips plan it as a solo boat.</p>}
          </section>
        )}

        {kind && (
          <section className="bl-sec">
            <h3>Gear that stays with this boat</h3>
            <div className="bl-checks">
              {!flat && ynBox(b.dedFloatBags, 'dedFloatBags', 'Float bags')}
              {!flat && ynBox(b.dedThighStraps, 'dedThighStraps', 'Thigh straps')}
              {ynBox(b.dedPainters, 'dedPainters', 'Painters')}
              {ynBox(b.dedBailer, 'dedBailer', 'Bailer and sponge')}
              {ynBox(b.sprayDeck, 'sprayDeck', 'Spray deck')}
            </div>
            <p className="muted small">Leave a box empty if you share one set between boats. It helps work out what's needed to outfit this one.</p>
          </section>
        )}

        {kind && (
          <section className="bl-sec">
            <h3>Owners and lending</h3>
            {/* v0.167: the same lending choice as the gear library, for every boat (SRO boats too). */}
            <label className="field bl-lend"><span className="field-label">Lending</span>
              <select value={boatLendTo(b) || ''} onChange={(e) => { const v = (e.target.value || undefined) as FleetBoat['lendTo']; save({ lendTo: v, lend: v ? 'yes' : 'no' }); }}>
                <option value="">Not for lending</option>
                {LEND_TO.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <label className="check bl-hide"><input type="checkbox" checked={!!b.hidden} onChange={(e) => save({ hidden: e.target.checked || undefined })} /> Hide from others <span className="muted small">(it won't show when others browse your boats)</span></label>
            <CoOwners owner={owner} b={b} save={save} />
          </section>
        )}

        <section className="bl-sec">
          <label className="field"><span className="field-label">Notes (optional)</span>
            <textarea rows={3} value={notes} maxLength={1000} placeholder="Repairs it's had, quirks, where it's stored…" onChange={(e) => setNotes(e.target.value)} onBlur={() => save({ notes: notes.trim() || undefined })} />
          </label>
        </section>
      </div>
    </Dialog>
  );
}

/** One outfitting list: a heading and a tick box per item. */
function OutfitList({ title, options, value, onChange }: { title: string; options: string[]; value: string[]; onChange: (l: string[]) => void }) {
  const on = (o: string) => value.some((v) => v.toLowerCase() === o.toLowerCase());
  return (
    <div className="bl-outlist">
      <h3>{title}</h3>
      <div className="bl-checks">
        {options.map((o) => (
          <label key={o} className="check"><input type="checkbox" checked={on(o)} onChange={() => onChange(on(o) ? value.filter((v) => v.toLowerCase() !== o.toLowerCase()) : [...value, o])} /> {OUTFIT_LABEL[o] || o}</label>
        ))}
      </div>
    </div>
  );
}
