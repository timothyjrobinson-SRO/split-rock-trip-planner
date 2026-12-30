import { useState } from 'react';
import { DriveButton } from '../components/DrivePick';
import { cropImages } from '../components/Cropper';
import { PersonSelect, money } from '../components/ui';
import { uploadPhoto } from '../lib/store';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { safeUrl, imgUrl } from '../lib/safe';
import { Dialog } from '../components/m3';
import { Comments } from '../components/Comments';

export type Receipt = { desc: string; amount: number; paidBy: string; enteredBy: string; date: string; category: string; split: string[]; photo?: string; created?: string };
type Payment = { from: string; to: string; amount: number; date: string };
const CATS = ['Campsites', 'Shuttle', 'Gas', 'Food', 'Rentals', 'Gear', 'Other'];

/**
 * Reservation and rental costs as receipts (v0.16): they flow into Costs on their own, split
 * between everyone, paid by whoever the reservation says (or the planner).
 */
export function bookedCosts(store: { list: <T>(k: string) => (T & { id: string })[]; get: <T>(k: string, id: string) => T | undefined }, ids: string[], plannerId?: string): (Receipt & { id: string; auto: true })[] {
  const out: (Receipt & { id: string; auto: true })[] = [];
  const cat = (k?: string) => (k === 'Campsite' || k === 'Permit' ? 'Campsites' : k === 'Shuttle' ? 'Shuttle' : k === 'Travel' ? 'Gas' : 'Other');
  for (const r of store.list<{ kind?: string; what?: string; cost?: number; noCost?: boolean; paidBy?: string; start?: string; number?: string }>('reservation')) {
    if (r.noCost || !(Number(r.cost) > 0)) continue;
    out.push({ id: 'resv-' + r.id, auto: true, desc: `Reservation: ${r.what || r.kind || r.number || 'booking'}`, amount: Number(r.cost), paidBy: r.paidBy || plannerId || ids[0] || '', enteredBy: '', date: r.start || '', category: cat(r.kind), split: ids });
  }
  const rental = store.get<{ need?: string; booked?: string; cost?: number; company?: string; paidBy?: string }>('itin', 'rental');
  // The shuttle's cost from the Pre-trip shuttle card (v0.43).
  const sh = store.get<{ shuttle?: string; shuttleCost?: string; shuttlePaidBy?: string; outfitter?: { name?: string } }>('itin', 'setup');
  const shCost = Number(String(sh?.shuttleCost || '').replace(/[$,]/g, ''));
  if (sh?.shuttle === 'yes' && shCost > 0) out.push({ id: 'shuttle', auto: true, desc: `Shuttle${sh.outfitter?.name ? `: ${sh.outfitter.name}` : ''}`, amount: shCost, paidBy: sh.shuttlePaidBy || plannerId || ids[0] || '', enteredBy: '', date: '', category: 'Shuttle', split: ids });
  if (rental?.need === 'yes' && rental.booked === 'yes' && Number(rental.cost) > 0) out.push({ id: 'rental', auto: true, desc: `Canoe rental${rental.company ? `: ${rental.company}` : ''}`, amount: Number(rental.cost), paidBy: rental.paidBy || plannerId || ids[0] || '', enteredBy: '', date: '', category: 'Rentals', split: ids });
  return out;
}

export function computeBalances(receipts: Receipt[], payments: Payment[], ids: string[]) {
  const bal: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
  const paid: Record<string, number> = { ...bal };
  const share: Record<string, number> = { ...bal };
  for (const r of receipts) {
    const split = r.split?.length ? r.split : ids;
    paid[r.paidBy] = (paid[r.paidBy] || 0) + r.amount;
    bal[r.paidBy] = (bal[r.paidBy] || 0) + r.amount;
    for (const p of split) {
      share[p] = (share[p] || 0) + r.amount / split.length;
      bal[p] = (bal[p] || 0) - r.amount / split.length;
    }
  }
  for (const p of payments) {
    bal[p.from] = (bal[p.from] || 0) + p.amount;
    bal[p.to] = (bal[p.to] || 0) - p.amount;
  }
  // Fewest transfers: biggest debtor pays biggest creditor.
  const debt = Object.entries(bal).filter(([, v]) => v < -0.005).map(([k, v]) => ({ k, v: -v })).sort((a, b) => b.v - a.v);
  const cred = Object.entries(bal).filter(([, v]) => v > 0.005).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v);
  const transfers: { from: string; to: string; amount: number }[] = [];
  let i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    const a = Math.min(debt[i].v, cred[j].v);
    transfers.push({ from: debt[i].k, to: cred[j].k, amount: Math.round(a * 100) / 100 });
    debt[i].v -= a;
    cred[j].v -= a;
    if (debt[i].v < 0.005) i++;
    if (cred[j].v < 0.005) j++;
  }
  return { bal, paid, share, transfers };
}

export default function Costs() {
  const { store, people, me, nameOf, tripId, meta } = useTripCtx();
  const ids = people.map((p) => p.id);
  const booked = bookedCosts(store, ids, (meta as { plannerId?: string }).plannerId);
  const receipts = [...store.list<Receipt>('receipt'), ...booked].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const payments = store.list<Payment>('payment');
  const { bal, paid, share, transfers } = computeBalances(receipts, payments, ids);
  const total = receipts.reduce((s, r) => s + r.amount, 0);
  const blank = (): Receipt => ({ desc: '', amount: 0, paidBy: me, enteredBy: me, date: new Date().toISOString().slice(0, 10), category: 'Food', split: ids });
  const [r, setR] = useState<Receipt>(blank());
  const [amt, setAmt] = useState('');
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // The split (who owes whom) opens once the group says all the costs are in (v0.42).
  const split = !!store.get<{ open?: boolean }>('itin', 'costSplit')?.open;
  const [confirmSplit, setConfirmSplit] = useState(false);

  const save = () => {
    const amount = parseFloat(amt.replace(/[$,]/g, ''));
    if (!r.desc.trim() || !(amount > 0) || !r.paidBy) return alert('Add a description, an amount and who paid.');
    const rec = { ...r, amount: Math.round(amount * 100) / 100, desc: r.desc.trim(), enteredBy: editId ? r.enteredBy : me, created: r.created || new Date().toISOString() };
    if (editId) store.put('receipt', editId, rec);
    else store.add('receipt', rec);
    setR(blank());
    setAmt('');
    setEditId(null);
    setAdding(false);
  };
  const photo = async (f0: FileList | File[] | null) => {
    const f = await cropImages(f0 ? [...f0].slice(0, 1) : []);
    if (!f?.[0]) return;
    setBusy(true);
    try {
      setR({ ...r, photo: await uploadPhoto(tripId, f[0], 'receipts') });
    } catch (e: any) {
      alert('Upload failed: ' + e.message);
    }
    setBusy(false);
  };
  const byCat = CATS.map((c) => [c, receipts.filter((x) => x.category === c).reduce((s, x) => s + x.amount, 0)] as const).filter(([, v]) => v > 0);

  return (
    <div className="stack">
      <section className="card">
        <h2><span className="h-ic" aria-hidden="true">💰</span>Trip costs</h2>
        <div className="costtotal"><span className="muted small">Current total</span><strong>{money(total)}</strong></div>
        {byCat.length > 0 && <p className="muted">{byCat.map(([c, v]) => `${c} ${money(v)}`).join(' · ')}</p>}
        {split ? (
          <div className="costsplit">
            <div className="row spread wrap"><h3>Splitting costs</h3><button className="text-btn small" onClick={() => store.put('itin', 'costSplit', { open: false })}>Hide the split</button></div>
        <table className="tbl">
            <thead><tr><th>Person</th><th>Paid</th><th>Share</th><th>Balance</th></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id}>
                  <td>{p.name}</td>
                  <td>{money(paid[p.id] || 0)}</td>
                  <td>{money(share[p.id] || 0)}</td>
                  <td className={bal[p.id] > 0.005 ? 'pos' : bal[p.id] < -0.005 ? 'neg' : ''}>{bal[p.id] > 0.005 ? 'is owed ' : bal[p.id] < -0.005 ? 'owes ' : ''}{money(Math.abs(bal[p.id] || 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>To settle up</h3>
          {transfers.length === 0 ? <p className="muted">All square.</p> : (
            <ul className="gearlist">
              {transfers.map((t) => (
                <li key={t.from + t.to}>
                  <div className="gname"><strong>{nameOf(t.from)}</strong> pays <strong>{nameOf(t.to)}</strong> {money(t.amount)}</div>
                  <button className="small" onClick={() => store.add('payment', { ...t, date: new Date().toISOString() })}>Mark paid</button>
                </li>
              ))}
            </ul>
          )}
          {payments.length > 0 && (
            <details>
              <summary className="muted">Payments recorded ({payments.length})</summary>
              <ul>{payments.map((p) => <li key={p.id}>{nameOf(p.from)} paid {nameOf(p.to)} {money(p.amount)} <button className="ghost small" onClick={() => store.remove('payment', p.id)}>undo</button></li>)}</ul>
            </details>
          )}
            </div>
        ) : (
          <div className="costsplit-closed">
            <p className="muted small">Who owes whom stays hidden until all the costs are in, so nobody pays early.</p>
            <button className="filled" onClick={() => setConfirmSplit(true)}>Split costs for group</button>
          </div>
        )}
        <Dialog open={confirmSplit} onClose={() => setConfirmSplit(false)} title="Are all the costs in?" actionLabel="Split costs" action={() => { store.put('itin', 'costSplit', { open: true, at: new Date().toISOString(), by: me }); setConfirmSplit(false); }}>
          <p>Splitting shows everyone what they owe and who to pay. Do this once every receipt and booking has been added.</p>
        </Dialog>
        <Comments thread="costs" label="Trip costs" />
      </section>

      <Dialog open={adding || !!editId} onClose={() => { setEditId(null); setAdding(false); setR(blank()); setAmt(''); }} title={editId ? 'Edit receipt' : 'Add a receipt'} actionLabel={editId ? 'Save' : 'Add'} action={save}>
        <div className="form">
          <label className="field"><span className="field-label">What for</span><input value={r.desc} placeholder="e.g. groceries at No Frills" onChange={(e) => setR({ ...r, desc: e.target.value })} /></label>
          <div className="row">
            <label className="field"><span className="field-label">Amount</span><input inputMode="decimal" placeholder="0.00" value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
            <label className="field"><span className="field-label">Category</span><select value={r.category} onChange={(e) => setR({ ...r, category: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
          </div>
          <div className="row">
            <label className="field"><span className="field-label">Paid by</span><PersonSelect value={r.paidBy} people={people} placeholder="Who paid?" onChange={(v) => setR({ ...r, paidBy: v })} /></label>
            <label className="field"><span className="field-label">Date</span><input type="date" value={r.date} onChange={(e) => setR({ ...r, date: e.target.value })} /></label>
          </div>
          <div>
            <span>Split between</span>{' '}
            <button className="linkish small" onClick={() => setR({ ...r, split: ids })}>everyone</button>
            <div className="chips">
              {people.map((p) => {
                const on = r.split.includes(p.id);
                return <button key={p.id} className={'chip' + (on ? ' on' : '')} onClick={() => setR({ ...r, split: on ? r.split.filter((x) => x !== p.id) : [...r.split, p.id] })}>{p.name}</button>;
              })}
            </div>
          </div>
          <div className="row wrap">
            <label className="button outlined">{busy ? 'Uploading…' : r.photo ? '✓ Receipt photo added' : '📷 Photo of receipt'}<input type="file" accept="image/*" hidden onChange={(e) => photo(e.target.files)} /></label>
            <DriveButton onFiles={photo} className="outlined" />
          </div>
          {!me && <p className="muted small">Pick your name at the top so the app records who entered each receipt.</p>}
        </div>
      </Dialog>

      <section className="card">
        <div className="row spread"><h2><span className="h-ic" aria-hidden="true">🧾</span>Receipts ({receipts.length})</h2><button className="filled small" onClick={() => setAdding(true)}>+ Add a receipt</button></div>
        <ul className="receipts">
          {receipts.map((x) => (
            <li key={x.id}>
              <div className="row spread">
                <strong>{x.desc}</strong>
                <strong>{money(x.amount)}</strong>
              </div>
              <div className="muted small">
                {x.category} {'·'} paid by {nameOf(x.paidBy)} {'·'} {x.date} {'·'} split {x.split?.length === ids.length ? 'evenly between everyone' : `between ${x.split.map(nameOf).join(', ')}`} {'·'} entered by {nameOf(x.enteredBy) || 'unknown'}
              </div>
              {'auto' in x ? <div className="muted small">From <button className="linkish small" onClick={() => go(`trip/${tripId}/reservations`)}>Reservations</button>. Change the cost or who paid there.</div> : <div className="row">
                {x.photo && <a href={safeUrl(x.photo)} target="_blank" rel="noreferrer"><img className="rthumb" src={imgUrl(x.photo)} alt="receipt" /></a>}
                <button className="ghost small" onClick={() => { setEditId(x.id); setR(x); setAmt(String(x.amount)); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</button>
                <button className="ghost small" onClick={() => confirm('Delete this receipt?') && store.remove('receipt', x.id)}>Delete</button>
              </div>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
