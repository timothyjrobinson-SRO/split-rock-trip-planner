import { useState } from 'react';
import { imgUrl, coverFor } from '../lib/safe';
import { posCss } from '../components/ThemeEditor';
import { fmtDist } from '../lib/units';
import { useItin } from '../lib/useItin';
import { isFlat, useTripCtx } from '../lib/trip';
import { dayLabel } from '../components/ui';
import { timeLabel } from '../components/TimePick';
import { calendarRange, tripCalendar } from '../lib/calendar';
import { useRiverDays } from './Route';
import { useTripInfo, withRiverDefaults } from './TripInfo';
import { useRecipes } from './Menu';
import { useBoats } from './Boats';
import { gearShown } from '../data/template';
import { emergencyText, profileStore, type Profile } from '../lib/profile';
import { locate } from '../lib/geo';

/**
 * Trip book (v0.127): the whole plan on paper, for the map case. It's a page laid out for printing:
 * the browser's Print (or Save as PDF) turns it into a PDF. Each section can be left out first.
 * Everything comes from the trip as saved on this device, so it also works offline.
 */

type GearItem = { id: string; name: string; group: 'communal' | 'personal'; category: string; removed?: boolean; qty?: number };
type GS = { gearId: string; personId: string; status: 'have' | 'borrow' | 'lend' };
type Meal = { recipeId?: string | null; title?: string; cooks?: string[]; skip?: string };
type Poi = { id: string; name: string; type?: string; icon?: string; description?: string; pos: [number, number] };
type Rapid = { id: string; name: string; difficulty?: string; portage?: string; pos: [number, number]; order?: number };

const PARTS = [
  ['crew', 'Crew and emergency contacts'],
  ['safety', 'Safety plan and emergency services'],
  ['days', 'Day by day'],
  ['features', 'Rapids and portages'],
  ['menu', 'Menu'],
  ['gear', 'Group gear'],
  ['medical', 'Medical and allergy notes'],
] as const;
type Part = (typeof PARTS)[number][0];

export default function TripBook() {
  const { setup, people, meta, route, river, nameOf, store, riverStore } = useItin();
  const ctx = useTripCtx();
  const { days } = useRiverDays(4);
  const { info: own } = useTripInfo();
  const info = withRiverDefaults(own, river, meta.routeId);
  const recipes = useRecipes();
  const { plan } = useBoats();
  const flat = isFlat(meta);
  const th = (meta as { theme?: import('../lib/trip').TripTheme }).theme;
  const bookBanner = (th?.banner === 'image' && th.bannerImg ? imgUrl(th.bannerImg) : th?.banner === 'none' ? '' : imgUrl(coverFor((meta as { cover?: string }).cover, meta.name) || '')) || '';
  const [on, setOn] = useState<Record<Part, boolean>>({ crew: true, safety: true, days: true, features: true, menu: true, gear: true, medical: false });
  const ps = profileStore();
  const going = (people as (typeof people[number] & { rsvp?: string; profileId?: string; phone?: string; medical?: string; epi?: string })[]).filter((p) => p.rsvp !== 'no');
  const prof = (p: { profileId?: string }) => (p.profileId ? ps.get<Profile>('profile', p.profileId) : undefined);
  const seatOf = (id: string) => {
    for (const b of plan.boats) for (const [seat, who] of Object.entries(b.seats)) if (who === id) return `${b.model || b.type}, ${seat}`;
    return '';
  };
  const tents = store.list<{ id: string; name?: string; ownerId: string; occupants: string[] }>('tent');
  const tentOf = (id: string) => { const t = tents.find((x) => x.occupants?.includes(id)); return t ? t.name || `${nameOf(t.ownerId).split(' ')[0]}'s tent` : ''; };
  const kmOf = (p: [number, number]) => (route.line.length > 1 ? locate(route.line, p).km : 0);
  const rapids = riverStore.list<Rapid>('rapid').sort((a, b) => (route.line.length > 1 ? kmOf(a.pos) - kmOf(b.pos) : 0) || (a.order ?? 0) - (b.order ?? 0));
  const portages = [...riverStore.list<Poi>('poi'), ...store.list<Poi>('poi')].filter((p) => p.type === 'portage' || p.icon === 'portage' || /\bportage\b/i.test(p.name)).sort((a, b) => kmOf(a.pos) - kmOf(b.pos));
  const gear = store.list<GearItem>('gear').filter((g) => g.group === 'communal' && gearShown(g, meta, store.list('child').length, store.list('dog').length));
  const gs = store.list<GS>('gearStatus');
  const hazards = (info.hazardList || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const overdue = setup.overdue ? new Date(setup.overdue).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  const medical = going.map((p) => {
    const x = prof(p);
    const notes = [x?.medCond === 'yes' && x.medCondText, (x?.epi === 'yes' || p.epi === 'yes') && `Epi-pen${x?.epiAllergy ? ` (${x.epiAllergy})` : ''}`, x?.dietAllergy && `Food allergy: ${x.dietAllergy}`, p.medical].filter(Boolean) as string[];
    return { name: p.name, notes };
  }).filter((m) => m.notes.length);

  return (
    <div className="tripbook">
      <div className="tb-controls no-print card">
        <div className="dc-head"><h2><span className="h-ic" aria-hidden="true">🖨</span>Trip book</h2></div>
        <p className="muted">The whole plan on paper, for the map case. Choose what goes in, then print it or save it as a PDF (in the print window, pick "Save as PDF").</p>
        <div className="tb-parts">
          {PARTS.map(([k, label]) => <label key={k} className="check"><input type="checkbox" checked={on[k]} onChange={(e) => setOn({ ...on, [k]: e.target.checked })} /> {label}</label>)}
        </div>
        {on.medical && <p className="warn small">Medical notes are private. Keep the printed copy with the trip's first aid kit, and shred it after the trip.</p>}
        <button className="filled" onClick={() => window.print()}>🖨 Print or save as PDF</button>
      </div>

      <article className="tb-paper">
        {/* The trip's look (v0.202): its banner picture (or trip photo) across the top, and its logo. */}
        {bookBanner && <div className="tb-banner" style={{ backgroundImage: `url("${bookBanner}")`, backgroundPosition: posCss(th?.bannerPos) }} aria-hidden="true" />}
        <header className={'tb-title' + (th?.logo ? ' has-logo' : '')}>
          {th?.logo && <img className="tb-logo" src={imgUrl(th.logo)} alt="" />}
          <h1>{meta.name}</h1>
          <p>{flat ? 'Flatwater' : 'Whitewater'} canoe trip · {river.name}{route.name ? `: ${route.name}` : ''}</p>
          <p>{calendarRange(tripCalendar(meta))} · {going.length} paddlers</p>
          <p className="tb-printed">Printed {new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}. Check the app for changes made after this date.</p>
        </header>

        {on.crew && (
          <section className="tb-sec">
            <h2>Crew</h2>
            <table className="tb-tbl">
              <thead><tr><th>Name</th><th>Phone</th><th>Emergency contact</th><th>Boat</th><th>Tent</th></tr></thead>
              <tbody>{going.map((p) => { const x = prof(p); return (
                <tr key={p.id}><td>{p.name}</td><td>{x?.phone || p.phone || ''}</td><td>{x ? emergencyText(x) : ''}</td><td>{seatOf(p.id)}</td><td>{tentOf(p.id)}</td></tr>
              ); })}</tbody>
            </table>
          </section>
        )}

        {on.safety && (
          <section className="tb-sec">
            <h2>Safety plan</h2>
            <dl className="tb-dl">
              <dt>Satellite messenger</dt><dd>{setup.satDevice ? `${nameOf(setup.satDevice)} carries it` : 'Not set'}</dd>
              <dt>Home contact</dt><dd>{setup.homeContact || 'Not set'}</dd>
              {setup.checkIns?.trim() && <><dt>Check-ins</dt><dd className="prewrap">{setup.checkIns}</dd></>}
              <dt>Call for help if no word by</dt><dd>{overdue || 'Not set'}</dd>
              {setup.launchTime && <><dt>Launch time on day 1</dt><dd>{timeLabel(setup.launchTime)}</dd></>}
              {flat && setup.windRules?.trim() && <><dt>Wind and lake crossings</dt><dd className="prewrap">{setup.windRules}</dd></>}
              {setup.safetyNotes?.trim() && <><dt>Other notes</dt><dd className="prewrap">{setup.safetyNotes}</dd></>}
              {hazards.length > 0 && <><dt>Hazards</dt><dd>{hazards.join(' · ')}</dd></>}
            </dl>
            <h3>Emergency services</h3>
            <dl className="tb-dl">
              {!river.emergencyServices.some((x) => /911/.test(x.phone || '')) && <><dt>Emergency</dt><dd>911</dd></>}
              {river.emergencyServices.map((x) => <div key={x.name} className="tb-row"><dt>{x.name}</dt><dd>{[x.phone, x.detail].filter(Boolean).join(' · ')}</dd></div>)}
              {([['hospital', 'Nearest hospital'], ['police', 'Police and search and rescue'], ['park', 'Park office or ranger'], ['cell', 'Cell coverage'], ['evac', 'Evacuation points']] as const).filter(([k]) => info[k]?.trim()).map(([k, label]) => (
                <div key={k} className="tb-row"><dt>{label}</dt><dd className="prewrap">{info[k]}</dd></div>
              ))}
            </dl>
          </section>
        )}

        {on.days && (
          <section className="tb-sec">
            <h2>Day by day</h2>
            {setup.putIn?.text && <p><strong>Put-in:</strong> {setup.putIn.text}{setup.takeOut?.text ? <> · <strong>Take-out:</strong> {setup.takeOut.text}</> : null}</p>}
            <ol className="tb-days">
              {days.map((d) => {
                const r = (store.get<{ dayTitle?: string; dayText?: string; notes?: string }>('riverDay', String(d.i)) || {});
                return (
                  <li key={d.i}>
                    <strong>{dayLabel(meta.startDate, d.i)}{r.dayTitle ? `: ${r.dayTitle}` : ''}</strong>
                    <div>{d.layover ? (d.spare ? `Spare day at ${d.from?.name || 'camp'} if wind-bound.` : `Rest day at ${d.from?.name || 'camp'}.`) : `${d.from?.name || '?'} to ${d.open ? 'as far as we get' : d.to?.name || '?'}${d.dist ? ` · ${fmtDist(d.dist)}` : ''}${d.hours ? ` · about ${d.hours.toFixed(1)} h` : ''}`}</div>
                    {d.rapids?.length > 0 && <div className="tb-small">Rapids: {d.rapids.map((x: Rapid) => `${x.name}${x.difficulty ? ` (${x.difficulty})` : ''}`).join(', ')}</div>}
                    {(r.dayText || r.notes) && !d.spare && <div className="tb-small prewrap">{r.dayText || r.notes}</div>}
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {on.features && (rapids.length > 0 || portages.length > 0) && (
          <section className="tb-sec">
            <h2>{flat ? 'Portages and rapids' : 'Rapids and portages'}</h2>
            {portages.length > 0 && (
              <table className="tb-tbl">
                <thead><tr><th>Portage</th><th>km</th><th>Notes</th></tr></thead>
                <tbody>{portages.map((p) => <tr key={p.id}><td>{p.name}</td><td>{route.line.length > 1 ? kmOf(p.pos).toFixed(1) : ''}</td><td>{p.description || ''}</td></tr>)}</tbody>
              </table>
            )}
            {rapids.length > 0 && (
              <table className="tb-tbl">
                <thead><tr><th>#</th><th>Rapid</th><th>Class</th><th>km</th><th>Portage</th></tr></thead>
                <tbody>{rapids.map((r, i) => <tr key={r.id}><td>{i + 1}</td><td>{r.name}</td><td>{r.difficulty || ''}</td><td>{route.line.length > 1 ? kmOf(r.pos).toFixed(1) : ''}</td><td>{r.portage || ''}</td></tr>)}</tbody>
              </table>
            )}
          </section>
        )}

        {on.menu && (
          <section className="tb-sec">
            <h2>Menu</h2>
            <table className="tb-tbl">
              <thead><tr><th>Day</th>{meta.slots.map((s) => <th key={s}>{s}</th>)}</tr></thead>
              <tbody>
                {Array.from({ length: meta.days }, (_, d) => (
                  <tr key={d}>
                    <td>{dayLabel(meta.startDate, d)}</td>
                    {meta.slots.map((s) => {
                      const m = store.get<Meal>('meal', `${d}-${s}`);
                      const name = m?.skip ? (m.skip === 'road' ? 'On the road' : '—') : recipes.find((x) => x.id === m?.recipeId)?.name || m?.title || '';
                      return <td key={s}>{name}{m?.cooks?.length ? <div className="tb-small">{m.cooks.map((c) => nameOf(c).split(' ')[0]).join(' & ')}</div> : null}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {on.gear && gear.length > 0 && (
          <section className="tb-sec">
            <h2>Group gear</h2>
            <table className="tb-tbl tb-gear">
              <thead><tr><th>Item</th><th>Bringing it</th><th>Packed</th></tr></thead>
              <tbody>{gear.map((g) => {
                const who = gs.filter((x) => x.gearId === g.id && x.status === 'have').map((x) => nameOf(x.personId).split(' ')[0]);
                return <tr key={g.id}><td>{g.name}</td><td>{who.join(', ')}</td><td className="tb-box">☐</td></tr>;
              })}</tbody>
            </table>
          </section>
        )}

        {on.medical && medical.length > 0 && (
          <section className="tb-sec tb-medical">
            <h2>Medical and allergy notes (private)</h2>
            <dl className="tb-dl">{medical.map((m) => <div key={m.name} className="tb-row"><dt>{m.name}</dt><dd>{m.notes.join(' · ')}</dd></div>)}</dl>
          </section>
        )}
        <p className="tb-foot">{ctx.meta.name} · Split Rock Outdoors trip planner</p>
      </article>
    </div>
  );
}
