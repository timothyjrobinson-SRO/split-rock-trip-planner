import { useState } from 'react';
import { uid } from '../lib/store';
import type { Child, Dog } from '../lib/profile';
import { Choice, YesNo } from './itin';

const yn = (v?: string) => (v === 'yes' ? 'yes' : v === 'no' ? 'no' : '?');

export const childSummary = (c: Child) =>
  [c.age && `age ${c.age}`, c.water === 'whitewater' ? 'runs whitewater' : c.water === 'portage' ? 'portages rapids' : '', c.pfd === 'yes' ? 'has a PFD' : c.pfd === 'no' ? 'needs a PFD' : '', c.helmet === 'yes' ? 'has a helmet' : c.helmet === 'no' ? 'needs a helmet' : ''].filter(Boolean).join(', ');
export const dogSummary = (d: Dog) => [d.size && d.size.toLowerCase(), d.sex && `${d.sex.toLowerCase()}${d.neutered ? (d.sex === 'Female' ? ' (spayed)' : ' (neutered)') : ''}`, !d.sex && d.neutered && 'neutered', d.neutered === false && 'not neutered or spayed', d.breed, d.water === 'whitewater' ? 'runs whitewater' : d.water === 'portage' ? 'portages rapids' : '', d.age && `age ${d.age}`, d.pfd === 'yes' ? 'has a PFD' : d.pfd === 'no' ? 'needs a PFD' : ''].filter(Boolean).join(', ');

/**
 * Children and dogs saved on a profile. With `picked`, each saved one gets a "bringing on this trip" tick.
 * New ones are added to the profile, so they're there for the next trip.
 */
export function FamilyEditor<T extends Child | Dog>({ kind, list, onChange, picked, onPick, askProfile, onAddToProfile }: { kind: 'child' | 'dog'; list: T[]; onChange: (l: T[]) => void; picked?: string[]; onPick?: (ids: string[]) => void; askProfile?: string; onAddToProfile?: (x: T) => void }) {
  const [ask, setAsk] = useState<T | null>(null);
  const [adding, setAdding] = useState<T | null>(list.length || !onPick ? null : ({ id: uid(), name: '' } as T));
  const [editId, setEditId] = useState('');
  const save = (x: T) => {
    if (!x.name.trim()) return;
    const exists = list.some((y) => y.id === x.id);
    onChange(exists ? list.map((y) => (y.id === x.id ? x : y)) : [...list, x]);
    if (!exists && onPick && picked) onPick([...picked, x.id]);
    if (!exists && askProfile && onAddToProfile) setAsk(x);
    setAdding(null); setEditId('');
  };
  const label = kind === 'child' ? 'child' : 'dog';
  return (
    <div className="family">
      {list.length > 0 && (
        <ul className="familylist">
          {list.map((x) => (
            <li key={x.id}>
              {editId === x.id ? <FamilyForm kind={kind} value={x} onSave={save} onCancel={() => setEditId('')} /> : (
                <div className="row spread wrap">
                  {onPick && picked ? (
                    <label className="check"><input type="checkbox" checked={picked.includes(x.id)} onChange={() => onPick(picked.includes(x.id) ? picked.filter((i) => i !== x.id) : [...picked, x.id])} /> <span><strong>{x.name}</strong> <span className="muted small">{kind === 'child' ? childSummary(x as Child) : dogSummary(x as Dog)}</span></span></label>
                  ) : (
                    <span><strong>{x.name}</strong> <span className="muted small">{kind === 'child' ? childSummary(x as Child) : dogSummary(x as Dog)}</span></span>
                  )}
                  <span className="row">
                    <button className="ghost small" onClick={() => setEditId(x.id)}>Edit</button>
                    <button className="ghost small" title={`Remove this ${label}`} onClick={() => onChange(list.filter((y) => y.id !== x.id))}>✕</button>
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {ask && (
        <div className="askprofile">
          <span>Add this {label} to {askProfile}'s profile?</span>
          <button className="primary small" onClick={() => { onAddToProfile?.(ask); setAsk(null); }}>Yes</button>
          <button className="small" onClick={() => setAsk(null)}>No, just this trip</button>
        </div>
      )}
      {adding ? <FamilyForm kind={kind} value={adding} onSave={save} onCancel={list.length ? () => setAdding(null) : undefined} /> : <button className="small" onClick={() => setAdding({ id: uid(), name: '' } as T)}>+ Add {list.length ? 'another' : 'a'} {label}</button>}
    </div>
  );
}

function FamilyForm<T extends Child | Dog>({ kind, value, onSave, onCancel }: { kind: 'child' | 'dog'; value: T; onSave: (x: T) => void; onCancel?: () => void }) {
  const [x, setX] = useState<T>(value);
  const set = (p: Partial<Child & Dog>) => setX((v) => ({ ...v, ...p }));
  const c = x as Child & Dog;
  return (
    <div className="familyform">
      <div className="row wrap">
        <label className="small">Name <input value={c.name} onChange={(e) => set({ name: e.target.value })} aria-label={kind === 'child' ? "Child's name" : "Dog's name"} /></label>
        {kind === 'dog' && <label className="small">Breed <input value={c.breed || ''} onChange={(e) => set({ breed: e.target.value })} aria-label="Breed" /></label>}
        <label className="small">Age <input className="tiny" value={c.age || ''} onChange={(e) => set({ age: e.target.value })} aria-label="Age" /></label>
      </div>
      {kind === 'child' && (
        <>
          <div className="fq"><span>Will they run whitewater or portage?</span><WaterChoice value={c.water} onChange={(water) => set({ water })} /></div>
          <div className="fq"><span>Do they have an appropriate PFD?</span><YesNo value={c.pfd} onChange={(pfd) => set({ pfd })} /></div>
          <div className="fq"><span>Do they have a helmet?</span><YesNo value={c.helmet} onChange={(helmet) => set({ helmet })} /></div>
        </>
      )}
      {kind === 'dog' && (
        <>
          <div className="fq"><span>Size</span><Choice value={c.size || ''} options={['Small', 'Medium', 'Large']} onChange={(v) => set({ size: (v || undefined) as Dog['size'] })} /></div>
          <div className="fq"><span>Male or female?</span><Choice value={c.sex || ''} options={['Male', 'Female']} onChange={(v) => set({ sex: (v || undefined) as Dog['sex'] })} /></div>
          <div className="fq"><span>Neutered or spayed?</span><Choice value={c.neutered === true ? 'Yes' : c.neutered === false ? 'No' : ''} options={['Yes', 'No']} onChange={(v) => set({ neutered: v === 'Yes' ? true : v === 'No' ? false : undefined })} /></div>
        </>
      )}
      {kind === 'dog' && <div className="fq"><span>Does your dog have a PFD?</span><YesNo value={c.pfd} onChange={(pfd) => set({ pfd })} /></div>}
      {kind === 'dog' && <div className="fq"><span>Will they run whitewater or portage?</span><WaterChoice value={c.water} onChange={(water) => set({ water })} /></div>}
      <div className="row">
        <button className="primary small" disabled={!c.name.trim()} onClick={() => onSave(x)}>Save {kind === 'child' ? 'child' : 'dog'}</button>
        {onCancel && <button className="ghost small" onClick={onCancel}>Cancel</button>}
      </div>
    </div>
  );
}

/** Same buttons for children and dogs: "Yes" (runs whitewater) or "Will Portage". */
function WaterChoice({ value, onChange }: { value?: string; onChange: (v: 'whitewater' | 'portage' | '') => void }) {
  return <Choice value={value === 'whitewater' ? 'Yes' : value === 'portage' ? 'Will Portage' : ''} options={['Yes', 'Will Portage']} onChange={(v) => onChange(v === 'Yes' ? 'whitewater' : v === 'Will Portage' ? 'portage' : '')} />;
}

export { yn };
