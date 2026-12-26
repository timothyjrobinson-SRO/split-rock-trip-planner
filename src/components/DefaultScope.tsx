import { useState, type ReactNode } from 'react';
import { isOwner, useDefaults } from '../lib/defaults';
import { Dialog } from './m3';

/**
 * Choices the app owner sees when changing content that came with the app (v0.104). Nobody else
 * sees these; for them every change is for their own trip, as before.
 */

/** "Also change the app's default list" tick box, shown only to the owner and only for default items. */
export function DefaultsTick({ show, checked, onChange, adding }: { show: boolean; checked: boolean; onChange: (v: boolean) => void; adding?: boolean }) {
  useDefaults();
  if (!show || !isOwner()) return null;
  return (
    <label className="check defaults-tick">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {adding ? 'Also add it to the app\'s default list, so new trips start with it' : 'Also change the app\'s default list, so new trips start with this'}
    </label>
  );
}

/**
 * Deleting something that came with the app. The owner is asked whether it goes from this trip only
 * or from the app's defaults too; everyone else just confirms (or not, where the page didn't before).
 */
export function useBakedDelete() {
  const [ask, setAsk] = useState<{ name: string; trip: () => void; all: () => void; note?: string } | null>(null);
  const request = (o: { name: string; baked: boolean; trip: () => void; all: () => void; note?: string }) => {
    if (o.baked && isOwner()) setAsk(o);
    else o.trip();
  };
  const el: ReactNode = (
    <Dialog open={!!ask} onClose={() => setAsk(null)} title={`Delete "${ask?.name || ''}"?`}
      supporting="This came with the app, so every new trip starts with it."
      footer={<>
        <button className="text-btn" onClick={() => setAsk(null)}>Cancel</button>
        <button className="outlined del-all" onClick={() => { ask?.trip(); ask?.all(); setAsk(null); }}>Delete from the app's defaults too</button>
        <button className="filled del-btn" autoFocus onClick={() => { ask?.trip(); setAsk(null); }}>Delete from this trip only</button>
      </>}>
      <p className="small muted">{ask?.note || '"Defaults too" means new trips won\'t start with it. Trips that already have it keep it.'}</p>
    </Dialog>
  );
  return { request, el };
}
