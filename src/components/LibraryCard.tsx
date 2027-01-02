/**
 * The SRO Gear Lending Library card on Gear › Borrow / lend (v0.184). Shows a library member what
 * the library has for them, with how many are free over this trip's dates, and their own bookings.
 * Borrowing itself happens in the library app (the buttons open it). Bookings that touch the trip are
 * copied into the trip (syncLibLoans), so they join Gear to return, the post-trip to-do list and the
 * return reminders.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { authOn, callSheet, isShared } from '../lib/store';
import { useAccount } from '../lib/auth';
import { LIB_URL, fmtDay, itemName, libPhoto, liveLibLoans, syncLibLoans, tripWindow, useLibrary, type LibItem } from '../lib/library';
import { Dialog } from './m3';

const STATUS_OTHER: Record<string, string> = { Pending: 'Requested', Approved: 'Approved', 'Checked out': 'Has it', 'Return pending': 'Returned, being checked in', Returned: 'Returned' };
const STATUS_NOTE: Record<string, string> = {
  Pending: 'Requested, waiting for the owner',
  Approved: 'Approved, not picked up yet',
  'Checked out': 'You have it',
  'Return pending': 'Returned, waiting for the owner to check it in',
  Returned: 'Returned',
};

function Thumb({ item }: { item: LibItem }) {
  const [src, setSrc] = useState('');
  useEffect(() => { let off = false; if (item.photo) libPhoto(item.id).then((d) => { if (!off) setSrc(d); }); return () => { off = true; }; }, [item.id, item.photo]);
  return src ? <img className="lib-ph" src={src} alt="" /> : <span className="lib-ph none" aria-hidden="true">{(item.category || '?').slice(0, 1)}</span>;
}

export function LibraryCard() {
  const { store, me, meta, nameOf } = useTripCtx();
  const acct = useAccount();
  const [start, end] = tripWindow(meta);
  const lib = useLibrary(start, end);
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [open, setOpen] = useState<LibItem | null>(null);
  // Bring my bookings for this trip into the trip, so the crew's borrowing features see them.
  useEffect(() => { if (lib.data?.loans) syncLibLoans(store, me, lib.data.loans, start, end); }, [lib.data, store, me, start, end]);

  const items = lib.data?.items || [];
  const cats = useMemo(() => [...new Set(items.map((i) => i.category))].sort(), [items]);
  const shown = items.filter((i) => (cat === 'all' || i.category === cat) && (!freeOnly || i.free > 0)
    && (!q.trim() || `${itemName(i)} ${i.category} ${i.description} ${i.owner}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => a.category.localeCompare(b.category) || itemName(a).localeCompare(itemName(b)));
  // Everyone's bookings for this trip (copied into the trip by each borrower's planner).
  const loans = liveLibLoans(store).sort((a, b) => a.start.localeCompare(b.start));
  const avail = (i: LibItem) => i.mine ? (i.free <= 0 && start ? 'Lent out for these dates' : 'In the library') : !start ? `${i.lendable} of ${i.qty}`
    : i.free <= 0 ? 'Booked for your dates' : i.qty > 1 ? `${i.free} of ${i.qty} free for your dates` : 'Free for your dates';

  let body;
  if (authOn && !acct) body = <p className="muted">Sign in to see the library.</p>;
  else if (!lib.data && lib.loading) body = <div className="sro-loader" role="status" aria-label="Loading the library"><svg viewBox="0 0 132 44" aria-hidden="true"><path className="lw" d="M-4,12 q11,-8 22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0" /><path className="lw b" d="M-4,24 q11,-8 22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0" /><path className="lw c" d="M-4,36 q11,-8 22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0" /></svg></div>;
  else if (!lib.data) body = <p className="muted">{lib.error || "The library couldn't be reached."} <button type="button" className="text-btn small" onClick={lib.reload}>Try again</button></p>;
  else if (!lib.data.member) body = <p className="muted">The library is for its members. Your planner account's address ({acct?.email || 'this account'}) isn't a library member yet. Ask a member to nominate you, or open the library to see how to join.</p>;
  else if (!lib.data.active) body = <p className="muted">Your library membership isn't active right now. Open the library for details.</p>;
  else body = (
    <>
      {loans.length > 0 && (
        <div className="lib-loans">
          <h3 className="lib-h">Library bookings for this trip</h3>
          <ul>
            {loans.map((l) => (
              <li key={l.id} className={'lib-loan s-' + l.status.replace(/\s/g, '-').toLowerCase()}>
                <span className="lib-loan-name"><strong>{l.personId === me ? 'You' : nameOf(l.personId).split(' ')[0]}</strong>: {l.qty > 1 ? `${l.qty} × ` : ''}{l.item}{l.owner ? <span className="muted"> from {l.owner}</span> : null}</span>
                <span className="lib-loan-when">{fmtDay(l.start)} to {fmtDay(l.end)}</span>
                <span className="lib-st">{(l.personId === me ? STATUS_NOTE[l.status] : STATUS_OTHER[l.status]) || l.status}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="lib-bar">
        <input type="search" className="lib-search" placeholder="Search the library" aria-label="Search the library" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="lib-free"><input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} /> Free for my dates only</label>
      </div>
      <div className="mv-chips" role="radiogroup" aria-label="Category">
        {['all', ...cats].map((c) => <button key={c} type="button" role="radio" aria-checked={cat === c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{c === 'all' ? 'All' : c}</button>)}
      </div>
      {!shown.length ? <p className="muted">Nothing matches.</p> : (
        <ul className="lib-list">
          {shown.map((i) => (
            <li key={i.id}>
              <button type="button" className={'lib-row' + (i.free <= 0 ? ' booked' : '')} onClick={() => setOpen(i)}>
                <Thumb item={i} />
                <span className="lib-main">
                  <span className="lib-name">{itemName(i)}{i.size ? <span className="muted"> · {i.size}</span> : null}{i.mine && <span className="tag lib-mine">Yours</span>}</span>
                  <span className="lib-sub">{i.category}{i.owner ? ` · ${i.owner}` : ''}{i.where ? ` · ${i.where}` : ''}</span>
                </span>
                <span className={'lib-av' + (i.free <= 0 ? ' no' : '')}>{avail(i)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );

  return (
    <section className="card lib-card">
      <h2><span className="h-ic" aria-hidden="true">📚</span>SRO Gear Lending Library</h2>
      <p className="muted">Gear SRO members lend to each other{start ? `, with what's free from ${fmtDay(start)} to ${fmtDay(end)}` : ''}. Requests, pick-ups and returns happen in the library; anything you book for this trip shows up here, in Gear to return and in your reminders.</p>
      {body}
      <div className="row wrap card-actions">
        <a className="button outlined small" href={LIB_URL} target="_blank" rel="noreferrer">Browse the library ↗</a>
        {lib.data?.active && <button type="button" className="text-btn small" onClick={lib.reload} disabled={lib.loading}>{lib.loading ? 'Checking…' : 'Refresh'}</button>}
      </div>
      <Dialog open={!!open} onClose={() => setOpen(null)} title={open ? itemName(open) : ''} closeX footer={<>
        <span className="spacer" />
        <button type="button" className="text-btn" onClick={() => setOpen(null)}>Close</button>
        <a className="button filled" href={LIB_URL} target="_blank" rel="noreferrer">{open?.mine ? 'Manage it in the library ↗' : 'Request it in the library ↗'}</a>
      </>}>
        {open && (
          <div className="lib-detail">
            <Thumb item={open} />
            <p className={'lib-av' + (open.free <= 0 ? ' no' : '')}>{avail(open)}</p>
            {open.description && <p>{open.description}</p>}
            <dl className="lib-dl">
              <dt>Category</dt><dd>{open.category}</dd>
              {open.size && <><dt>Size</dt><dd>{open.size}</dd></>}
              {open.condition && <><dt>Condition</dt><dd>{open.condition}</dd></>}
              {open.owner && <><dt>Lent by</dt><dd>{open.owner}{open.where ? `, ${open.where}` : ''}</dd></>}
              {open.components && <><dt>Comes with</dt><dd>{open.components}</dd></>}
              {open.instructions && <><dt>Instructions</dt><dd>{open.instructions}</dd></>}
              <dt>Who can borrow</dt><dd>{open.access === 'Core' ? 'Core members' : 'All members'}</dd>
            </dl>
            <p className="muted small">{open.mine ? 'This is your own gear in the library.' : 'Search for it in the library to request it for your dates.'}</p>
          </div>
        )}
      </Dialog>
    </section>
  );
}

/**
 * Keeps my library bookings for this trip up to date in the background (v0.184), at most every
 * 30 minutes per trip, so reminders and the to-do lists work without opening the library card.
 */
export function LibrarySync() {
  const { store, me, meta, tripId } = useTripCtx();
  const acct = useAccount();
  useEffect(() => {
    if (!me || (authOn && !acct) || !isShared) return;
    const key = 'srtp:libSync:' + tripId;
    const last = +(sessionStorage.getItem(key) || 0);
    if (Date.now() - last < 30 * 60000) return;
    sessionStorage.setItem(key, String(Date.now()));
    const [start, end] = tripWindow(meta);
    if (!start) return;
    callSheet({ action: 'library', start, end }).then((j: any) => { if (j?.ok && j.active) syncLibLoans(store, me, j.loans, start, end); }).catch(() => { /* try next time */ });
  }, [me, acct, tripId, store, meta]);
  return null;
}
