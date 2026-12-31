/**
 * One boat repair, added or changed in a window (v0.198). Used by the trip's "Repairs before the trip"
 * card and by a boat's details (boat list and gear shed). Repairs are kept with the boat on each trip
 * (its boat answers), so they appear on the to-do list of whoever is doing them on that trip.
 */
import { useEffect, useState } from 'react';
import { Dialog } from './m3';

export type RepairDraft = { id?: string; text: string; doer?: string; by?: string; done?: boolean };
type Opt = { value: string; label: string };

export function RepairDialog({ open, initial, places, placeLabel = 'Boat', people, onSave, onDelete, onClose }: {
  open: boolean; initial: RepairDraft & { place?: string }; onClose: () => void;
  /** When adding: which boat (in a trip) or which trip (in a boat's details) it's for. */
  places?: Opt[]; placeLabel?: string;
  /** Who can do it; leave out where it isn't known. */
  people?: Opt[] | ((place: string) => Opt[]);
  onSave: (r: RepairDraft, place?: string) => void; onDelete?: () => void;
}) {
  const [d, setD] = useState(initial);
  useEffect(() => { if (open) setD(initial); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const who = typeof people === 'function' ? (d.place ? people(d.place) : []) : people || [];
  const ok = !!d.text.trim() && (!places || !!d.place);
  return (
    <Dialog open={open} onClose={onClose} title={initial.id ? 'Edit repair' : 'Add a repair'}
      footer={<>
        {onDelete && initial.id && <button type="button" className="text-btn danger" onClick={onDelete}>Delete</button>}
        <span className="spacer" />
        <button type="button" className="text-btn" onClick={onClose}>Cancel</button>
        <button type="button" className="filled" disabled={!ok} onClick={() => onSave({ id: d.id, text: d.text.trim(), doer: d.doer || undefined, by: d.by || undefined, done: d.done }, d.place)}>{initial.id ? 'Save' : 'Add repair'}</button>
      </>}>
      <div className="form-stack rp-form">
        {places && (
          <label className="field"><span className="field-label">{placeLabel}</span>
            <select value={d.place || ''} onChange={(e) => setD({ ...d, place: e.target.value })}>
              <option value="">Choose…</option>
              {places.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        )}
        <label className="field"><span className="field-label">What needs fixing</span>
          <input value={d.text} onChange={(e) => setD({ ...d, text: e.target.value })} placeholder="e.g. patch the stern skid plate" maxLength={160} autoFocus />
        </label>
        <div className="form-row">
          {who.length > 0 && (
            <label className="field grow"><span className="field-label">Who will do it</span>
              <select value={d.doer || ''} onChange={(e) => setD({ ...d, doer: e.target.value })}>
                <option value="">The boat's owner</option>
                {who.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          )}
          <label className="field"><span className="field-label">Finish by</span>
            <input type="date" value={d.by || ''} onChange={(e) => setD({ ...d, by: e.target.value })} />
          </label>
        </div>
        {initial.id && <label className="check"><input type="checkbox" checked={!!d.done} onChange={(e) => setD({ ...d, done: e.target.checked })} /> Done</label>}
      </div>
    </Dialog>
  );
}
