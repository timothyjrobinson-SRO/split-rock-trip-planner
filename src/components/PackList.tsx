import { useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { myProfileId, profileIdFor, profileStore, type Profile } from '../lib/profile';
import { Dialog } from './m3';
import { Section } from './ui';
import { GearImg, GearItemDialog, useMyLib, type GearLibItem } from '../profile/GearLibrary';
import { go } from '../lib/useHash';

/**
 * Personal gear list (v0.137): what this person is bringing on this trip, picked from their gear
 * library on their profile. Each pick is copied into the trip (name, brand, category, photo), so
 * the list stays put even if the library changes later, and it can be ticked off as it's packed.
 */
type Pack = { items: (GearLibItem & { packed?: boolean })[] };

export function PersonalPackList() {
  const { store, me, people } = useTripCtx();
  const person = people.find((p) => p.id === me) as { id: string; name: string; profileId?: string } | undefined;
  const pid = profileIdFor(person) || myProfileId();
  const ps = profileStore();
  const prof = pid ? ps.get<Profile>('profile', pid) : undefined;
  // Only the person's own library is read here; a Drive-kept one comes from this device's copy.
  const { lib, save: saveLib, link, hasCopy } = useMyLib(prof, pid === myProfileId() ? pid : null, (x) => { const fresh = ps.get<Profile>('profile', pid!); if (fresh) ps.put('profile', pid!, { ...fresh, ...x, updated: new Date().toISOString() }); });
  const pack = (me && store.get<Pack>('packList', me)) || { items: [] };
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  if (!me) return null;
  const save = (items: Pack['items']) => store.put('packList', me, { items });
  const openPicker = () => { setPick(pack.items.map((i) => i.id)); setOpen(true); };
  const apply = () => {
    const keep = pack.items.filter((i) => pick.includes(i.id));
    const added = lib.items.filter((i) => pick.includes(i.id) && !keep.some((k) => k.id === i.id)).map((i) => ({ ...i, packed: false }));
    save([...keep, ...added]);
    setOpen(false);
  };
  const cats = [...new Set([...lib.cats, ...lib.items.map((i) => i.cat)])];
  const byCat = <T extends GearLibItem>(list: T[]) => cats.concat([...new Set(list.map((i) => i.cat))].filter((c) => !cats.includes(c))).map((c) => [c, list.filter((i) => i.cat === c).sort((a, b) => a.name.localeCompare(b.name))] as const).filter(([, l]) => l.length);
  const packed = pack.items.filter((i) => i.packed).length;
  const canWriteLib = !!pid && pid === myProfileId() && !!prof;
  return (
    <Section collapsible defaultOpen icon="🧳" title="Personal gear list" summary={pack.items.length ? `${packed} of ${pack.items.length} packed` : 'Nothing added'}>
      <p className="muted small">What you're bringing on this trip, picked from your own gear library. Tick things off as you pack.</p>
      {pack.items.length ? (
        <div className="pl-groups">
          {byCat(pack.items).map(([cat, list]) => (
            <div key={cat} className="pl-group">
              <h4>{cat}</h4>
              <ul className="pl-list">
                {list.map((i) => (
                  <li key={i.id} className={i.packed ? 'packed' : ''}>
                    <label className="check">
                      <input type="checkbox" checked={!!i.packed} onChange={(e) => save(pack.items.map((x) => (x.id === i.id ? { ...x, packed: e.target.checked } : x)))} />
                      <GearImg className="pl-thumb" src={i.photo} />
                      <span><strong>{i.qty && i.qty > 1 ? `×${i.qty} ` : ''}{i.name}</strong>{i.brand && <span className="muted"> · {i.brand}</span>}{i.where && <span className="muted small"> · 📦 {i.where}</span>}</span>
                    </label>
                    <button type="button" className="icon-btn sm" aria-label={`Take ${i.name} off the list`} title="Take off the list" onClick={() => save(pack.items.filter((x) => x.id !== i.id))}>✕</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : <p className="ask-help">Nothing on your list yet.</p>}
      <div className="row wrap card-actions">
        <button type="button" className="filled small" onClick={openPicker}>+ Add from my gear</button>
        {/* v0.181: straight to your own gear library. */}
        <button type="button" className="outlined small" onClick={() => go('gear-library')}>Open my gear library</button>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Add from my gear" wide closeX
        supporting="Tick everything you're bringing on this trip."
        footer={<>
          {canWriteLib && <button type="button" className="text-btn" onClick={() => setAdding(true)}>+ New item</button>}
          <span className="spacer" />
          <button type="button" className="text-btn" onClick={() => setOpen(false)}>Cancel</button>
          <button type="button" className="filled" onClick={apply}>Save ({pick.length})</button>
        </>}>
        {lib.items.length ? (
          <div className="pl-pick">
            {!!lib.sets?.length && (
              <div className="pl-sets">
                <span className="field-label">Add a whole set</span>
                <div className="gl-setchips">
                  {lib.sets.map((st) => { const ids = st.items.filter((id) => lib.items.some((i) => i.id === id)); const all = ids.length > 0 && ids.every((id) => pick.includes(id)); return (
                    <button key={st.id} type="button" className={'chip' + (all ? ' on' : '')} aria-pressed={all} disabled={!ids.length}
                      onClick={() => setPick(all ? pick.filter((x) => !ids.includes(x)) : [...new Set([...pick, ...ids])])}>{all ? '✓ ' : '+ '}{st.name} <span className="muted small">{ids.length}</span></button>
                  ); })}
                </div>
              </div>
            )}
            {byCat(lib.items).map(([cat, list]) => (
              <fieldset key={cat} className="pl-pickcat">
                <legend>
                  {cat}
                  <button type="button" className="text-btn small" onClick={() => { const ids = list.map((i) => i.id); const all = ids.every((id) => pick.includes(id)); setPick(all ? pick.filter((x) => !ids.includes(x)) : [...new Set([...pick, ...ids])]); }}>
                    {list.every((i) => pick.includes(i.id)) ? 'None' : 'All'}
                  </button>
                </legend>
                {list.map((i) => (
                  <label key={i.id} className="check pl-pickrow">
                    <input type="checkbox" checked={pick.includes(i.id)} onChange={(e) => setPick(e.target.checked ? [...pick, i.id] : pick.filter((x) => x !== i.id))} />
                    <GearImg className="pl-thumb" src={i.photo} />
                    <span>{i.name}{i.brand && <span className="muted"> · {i.brand}</span>}</span>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        ) : (
          <div className="ask-help">
            <p>{hasCopy ? 'Your gear library is empty. It lives on your profile, outside any trip, so you only fill it in once.' : 'Your gear library is kept in your Google Drive. Open it once on this device to bring a copy here.'}</p>
            <button type="button" className="outlined small" onClick={() => { setOpen(false); go('gear-library'); }}>Open my gear library</button>
          </div>
        )}
      </Dialog>
      {canWriteLib && (
        <GearItemDialog open={adding} item={null} cats={lib.cats} drive={link} onClose={() => setAdding(false)}
          onSave={(it, newCat) => {
            saveLib({ cats: newCat && !lib.cats.includes(newCat) ? [...lib.cats, newCat] : lib.cats, items: [...lib.items, it] });
            setPick((x) => [...x, it.id]);
            setAdding(false);
          }} />
      )}
    </Section>
  );
}
