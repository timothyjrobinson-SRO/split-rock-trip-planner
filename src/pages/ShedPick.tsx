/**
 * #/shed-pick (v0.193): the gear shed as a picker, opened by the SRO Gear Lending Library in a window
 * (an iframe) from its "Add equipment" panel. People tick what they'd like to lend; each ticked item
 * is listed in the library and stays in step with the gear shed after that (lib/shedLink.ts).
 *
 * Tells the library page when it's done or closed with postMessage({ sroShed: 'done', count }) or
 * ({ sroShed: 'close' }). The messages carry no gear details. Opened on its own (not in the library),
 * the close button goes to the gear shed instead.
 */
import { useEffect, useMemo, useState } from 'react';
import { callSheet, useTrip, isShared } from '../lib/store';
import { account } from '../lib/auth';
import { go } from '../lib/useHash';
import { myProfileId, profileStore, type Profile } from '../lib/profile';
import { useMyLib, GearPic, CONDITIONS, LEND_TO, type GearLibItem, type GearCondition } from '../profile/GearLibrary';
import { listInLibrary, BORROW_ORIGIN } from '../lib/shedLink';
import { Loader } from '../components/ui';

const inFrame = (() => { try { return window.parent !== window; } catch { return true; } })();
const tell = (msg: object) => { if (inFrame) window.parent.postMessage(msg, '*'); };

type Choice = { brand: string; lendTo: 'core' | 'guests'; condition: GearCondition; libCat: string };

export default function ShedPick() {
  const ps = useTrip(profileStore());
  const pid = myProfileId();
  const p = pid ? ps.get<Profile>('profile', pid) : undefined;
  const set = (part: Partial<Profile>) => {
    if (!pid) return;
    profileStore().put('profile', pid, { ...profileStore().get<Profile>('profile', pid), ...part, updated: new Date().toISOString() } as Profile);
  };
  const { lib, hasCopy } = useMyLib(p, pid || null, set);
  const [member, setMember] = useState<'checking' | 'yes' | 'no' | 'inactive' | 'error'>('checking');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Record<string, Choice>>({});
  const [busy, setBusy] = useState<{ done: number; of: number } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [doneCount, setDoneCount] = useState(0);
  // v0.206: the library's categories. Each item gets one when it's listed; the gear shed keeps its own.
  const [libCats, setLibCats] = useState<string[]>([]);

  useEffect(() => {
    if (!isShared) { setMember('error'); return; }
    callSheet({ action: 'library' })
      .then((j: any) => { setLibCats(Array.isArray(j.categories) ? j.categories : []); setMember(!j.member ? 'no' : j.active ? 'yes' : 'inactive'); })
      .catch(() => setMember('error'));
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) close(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  });

  const close = () => (inFrame ? tell({ sroShed: 'close' }) : go('gear-library'));
  const items = useMemo(() => {
    const t = q.trim().toLowerCase();
    return lib.items.filter((i) => !t || [i.name, i.brand, i.cat, i.sub, i.desc].some((x) => (x || '').toLowerCase().includes(t)));
  }, [lib.items, q]);
  const groups = useMemo(() => {
    const order = [...lib.cats, ...new Set(items.map((i) => i.cat).filter((c) => !lib.cats.includes(c)))];
    return order.map((c) => [c, items.filter((i) => i.cat === c).sort((a, b) => a.name.localeCompare(b.name))] as const).filter(([, l]) => l.length);
  }, [items, lib.cats]);

  const toggle = (i: GearLibItem) => setPicked((m) => {
    const n = { ...m };
    if (n[i.id]) delete n[i.id];
    else n[i.id] = { brand: i.brand || '', lendTo: i.lendTo || 'core', condition: i.condition && i.condition !== 'poor' && i.condition !== 'repair' ? i.condition : 'good', libCat: guessCat(i) };
    return n;
  });
  /** The library category to start on: one named like the item's subcategory or category, else Other. */
  const guessCat = (i: GearLibItem) => {
    const f = (x?: string) => (x ? libCats.find((c) => c.toLowerCase() === x.trim().toLowerCase()) : undefined);
    return f(i.sub) || f(i.cat) || (libCats.includes('Other') ? 'Other' : libCats[0] || 'Other');
  };
  const change = (id: string, part: Partial<Choice>) => setPicked((m) => ({ ...m, [id]: { ...m[id], ...part } }));
  const ids = Object.keys(picked);
  const missing = ids.filter((id) => !picked[id].brand.trim());

  const submit = async () => {
    if (!ids.length || missing.length || busy) return;
    const chosen = lib.items.filter((i) => picked[i.id]).map((i) => ({ ...i, brand: picked[i.id].brand.trim(), lendTo: picked[i.id].lendTo, condition: picked[i.id].condition }));
    setErrors({});
    setBusy({ done: 0, of: chosen.length });
    try {
      const res = await listInLibrary(chosen, (done) => setBusy({ done, of: chosen.length }), Object.fromEntries(ids.map((id) => [id, picked[id].libCat])));
      const errs: Record<string, string> = {};
      let ok = 0;
      for (const [id, r] of Object.entries(res)) { if (r.error) errs[id] = r.error; else ok++; }
      setErrors(errs);
      setPicked((m) => Object.fromEntries(Object.entries(m).filter(([id]) => errs[id])));
      setDoneCount((n) => n + ok);
      if (ok && !Object.keys(errs).length) tell({ sroShed: 'done', count: ok });
    } catch (e) {
      setErrors({ _: (e as Error).message });
    } finally { setBusy(null); }
  };
  const finish = () => (doneCount ? tell({ sroShed: 'done', count: doneCount }) : close());

  let body: React.ReactNode;
  if (member === 'checking' || (!hasCopy && p?.gearLibDrive)) body = <Loader label="Opening your gear shed" />;
  else if (member === 'no') body = <div className="shp-msg"><h2>Not a library member</h2><p>Your planner account ({account()?.email || 'this Google account'}) isn't a member of the Gear Lending Library. Sign in to both with the same Google account.</p></div>;
  else if (member === 'inactive') body = <div className="shp-msg"><h2>Membership on hold</h2><p>Your library membership isn't active right now, so you can't list gear.</p></div>;
  else if (member === 'error') body = <div className="shp-msg"><h2>Can't reach the library</h2><p>Check your connection and try again.</p></div>;
  else if (!p) body = <div className="shp-msg"><h2>No paddler profile yet</h2><p>Your gear shed lives on your planner profile. Make one at planner.splitrockoutdoors.ca first.</p></div>;
  else if (!lib.items.length) body = <div className="shp-msg"><h2>Your gear shed is empty</h2><p>Add gear to your gear shed in the planner, then come back here to lend it.</p></div>;
  else body = (
    <>
      <div className="shp-tools">
        <input className="shp-search" type="search" placeholder="Search your gear" aria-label="Search your gear" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {errors._ && <p className="shp-err" role="alert">{errors._}</p>}
      {groups.map(([cat, list]) => (
        <section key={cat} className="shp-group">
          <h2>{cat}<span>{list.length}</span></h2>
          <ul>
            {list.map((i) => {
              const c = picked[i.id];
              const listed = !!i.lib;
              return (
                <li key={i.id} className={'shp-row' + (c ? ' on' : '') + (listed ? ' listed' : '')}>
                  <label className="shp-main">
                    {listed ? <span className="shp-done" aria-hidden="true">✓</span>
                      : <input type="checkbox" className="gg-ck" checked={!!c} disabled={!!busy} onChange={() => toggle(i)} aria-label={`List ${i.name}`} />}
                    <GearPic item={i} className="shp-pic" />
                    <span className="shp-name"><strong>{i.name}</strong>{(i.brand || i.size) && <small>{[i.brand, i.size].filter(Boolean).join(' · ')}</small>}</span>
                    {listed && <span className="shp-pill">In the library</span>}
                    {!listed && i.qty && i.qty > 1 && <span className="shp-qty">×{i.qty}</span>}
                  </label>
                  {c && (
                    <div className="shp-opts">
                      <label><span>Maker</span><input value={c.brand} placeholder="Needed by the library" onChange={(e) => change(i.id, { brand: e.target.value })} aria-invalid={!c.brand.trim()} /></label>
                      {libCats.length > 0 && <label><span>Library category</span>
                        <select value={c.libCat} onChange={(e) => change(i.id, { libCat: e.target.value })}>
                          {libCats.map((k) => <option key={k} value={k}>{k}</option>)}
                        </select>
                      </label>}
                      <label><span>Who can borrow it</span>
                        <select value={c.lendTo} onChange={(e) => change(i.id, { lendTo: e.target.value as Choice['lendTo'] })}>
                          {LEND_TO.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </label>
                      <label><span>Condition</span>
                        <select value={c.condition} onChange={(e) => change(i.id, { condition: e.target.value as GearCondition })}>
                          {CONDITIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </label>
                    </div>
                  )}
                  {errors[i.id] && <p className="shp-err" role="alert">{errors[i.id]}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );

  return (
    <div className="shp">
      <header className="shp-head">
        <div>
          <h1>Your gear shed</h1>
          <p>Tick the gear you'd like to lend. Each item stays in step: change it in the planner or in the library and the other follows. Categories are the exception: pick a library category here, and each app keeps its own after that.</p>
        </div>
        <button type="button" className="shp-x" aria-label="Close" onClick={finish} disabled={!!busy}>×</button>
      </header>
      <main className="shp-body">{body}</main>
      {member === 'yes' && lib.items.length > 0 && (
        <footer className="shp-foot">
          {busy ? <span className="shp-status" role="status">Listing {Math.min(busy.done + 1, busy.of)} of {busy.of}…</span>
            : doneCount ? <span className="shp-status ok" role="status">✓ {doneCount} listed in the library</span>
            : <span className="shp-status">{ids.length ? `${ids.length} selected` : 'Nothing selected yet'}{missing.length ? ` · add the maker for ${missing.length}` : ''}</span>}
          <span className="spacer" />
          <button type="button" className="text-btn" onClick={finish} disabled={!!busy}>{doneCount ? 'Done' : 'Cancel'}</button>
          <button type="button" className="filled shp-go" onClick={submit} disabled={!ids.length || !!missing.length || !!busy}>
            {busy ? 'Listing…' : ids.length > 1 ? `List ${ids.length} items` : 'List in the library'}
          </button>
        </footer>
      )}
    </div>
  );
}
export { BORROW_ORIGIN };
