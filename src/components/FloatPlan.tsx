import { Linkify } from './ui';
import { applyTheme } from '../lib/theme';
import { imgUrl } from '../lib/safe';
import { posCss } from './ThemeEditor';
import { fmtDistRound } from '../lib/units';
import { useEffect, useState } from 'react';
import { useItin } from '../lib/useItin';
import { isFlat, useTripCtx } from '../lib/trip';
import { callSheet, isShared } from '../lib/store';
import { dayLabel } from './ui';
import { timeLabel } from './TimePick';
import { Dialog } from './m3';
import { useRiverDays } from '../pages/Route';
import { useTripInfo, withRiverDefaults } from '../pages/TripInfo';
import { useIsLeader } from '../pages/Dashboard';
import { calendarRange, tripCalendar } from '../lib/calendar';

/**
 * Float plan link (v0.127). A read-only page for the people at home: the route, the dates, who's
 * going, each day's plan, when the group checks in and when (and whom) to call if there's no word.
 * A trip member publishes a copy to the Sheet; the link opens it with no sign-in. Medical details,
 * phone numbers and everything else about the trip stay out. Publishing again keeps the same link.
 */

export type FloatPlan = {
  v: 1;
  name: string;
  kind: 'Whitewater' | 'Flatwater';
  river: string;
  route: string;
  dates: string;
  putIn?: string;
  takeOut?: string;
  launch?: string;
  days: { label: string; text: string }[];
  crew: string[];
  sat?: string;
  checkIns?: string;
  overdue?: string;
  call: { name: string; phone?: string; detail?: string }[];
  emergency: { label: string; text: string }[];
  hazards: string[];
  windRules?: string;
  /** The trip's look (v0.202): colours, heading font, logo and banner picture, so the page matches. */
  theme?: { primary?: string; secondary?: string; font?: string; logo?: string; banner?: string; pos?: { x: number; y: number } };
};

type FloatLink = { token: string; at: string; by?: string };
export const floatUrl = (token: string) => location.origin + location.pathname + '#/float/' + token;
const overdueText = (iso?: string) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

/** Builds the float plan from the trip as it stands now. */
export function useFloatPlanData(): FloatPlan {
  const { setup, people, meta, route, river, nameOf } = useItin();
  const { days } = useRiverDays(4);
  const { info: own } = useTripInfo();
  const info = withRiverDefaults(own, river, meta.routeId);
  const cal = tripCalendar(meta);
  const flat = isFlat(meta);
  const going = (people as { id: string; name: string; rsvp?: string }[]).filter((p) => p.rsvp !== 'no');
  return {
    v: 1,
    name: meta.name,
    kind: flat ? 'Flatwater' : 'Whitewater',
    river: river.name,
    route: route.name,
    dates: calendarRange(cal),
    putIn: setup.putIn?.text,
    takeOut: setup.takeOut?.text,
    launch: setup.launchTime ? timeLabel(setup.launchTime) : undefined,
    days: days.map((d) => ({
      label: dayLabel(meta.startDate, d.i),
      text: d.layover
        ? d.spare ? `Spare day at ${d.from?.name || 'camp'} if the wind keeps us off the water. If we don't need it, we come out a day early.` : `Rest day at ${d.from?.name || 'camp'}.`
        : `${d.from?.name || '?'} to ${d.open ? 'no set campsite (as far as we get)' : d.to?.name || '?'}${d.dist ? `, about ${fmtDistRound(d.dist)}` : ''}.`,
    })),
    crew: going.map((p) => p.name),
    sat: setup.satDevice ? nameOf(setup.satDevice) : undefined,
    checkIns: setup.checkIns?.trim() || undefined,
    overdue: overdueText(setup.overdue) || undefined,
    call: river.emergencyServices.map((x) => ({ name: x.name, phone: x.phone, detail: x.detail })),
    emergency: ([['hospital', 'Nearest hospital'], ['police', 'Police and search and rescue'], ['park', 'Park office or ranger'], ['evac', 'Evacuation points']] as const)
      .filter(([k]) => info[k]?.trim()).map(([k, label]) => ({ label, text: info[k].trim() })),
    hazards: (info.hazardList || '').split('\n').map((x) => x.trim()).filter(Boolean),
    windRules: flat ? setup.windRules?.trim() || undefined : undefined,
    theme: (() => {
      const t = meta.theme;
      if (!t) return undefined;
      // Only addresses (not pictures stored inside the trip) fit in a float plan.
      const addr = (u?: string) => (u && /^https:/.test(u) ? u : undefined);
      const banner = t.banner === 'image' ? addr(t.bannerImg) : t.banner === 'none' ? undefined : addr(meta.cover);
      return { primary: t.primary, secondary: t.secondary, font: t.font, logo: addr(t.logo), banner, pos: t.bannerPos };
    })(),
  };
}

/** In the safety card: make, update, copy or stop the float plan link. */
export function FloatPlanShare() {
  const { store } = useTripCtx();
  const leader = useIsLeader();
  const plan = useFloatPlanData();
  const link = store.get<FloatLink>('itin', 'floatLink');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const { tripId } = useTripCtx();
  const publish = async () => {
    setBusy(true); setErr('');
    try {
      const j = await callSheet({ action: 'floatPlan', trip: tripId, plan });
      store.put('itin', 'floatLink', { token: j.token, at: j.updated_at || new Date().toISOString() });
    } catch (e: any) { setErr(String(e?.message || e)); }
    setBusy(false);
  };
  const stop = async () => {
    if (!confirm('Stop sharing the float plan? The link will stop working for everyone who has it.')) return;
    setBusy(true); setErr('');
    try { await callSheet({ action: 'floatPlan', trip: tripId, stop: true }); store.remove('itin', 'floatLink'); } catch (e: any) { setErr(String(e?.message || e)); }
    setBusy(false);
  };
  const copy = () => { if (!link) return; navigator.clipboard?.writeText(floatUrl(link.token)); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  if (!isShared) return null;
  return (
    <>
      <button className="tonal small" onClick={() => setOpen(true)}>{link ? '🔗 Float plan link' : '🔗 Share a float plan link'}</button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} title="Float plan link" wide closeX={!busy}
        supporting="A read-only page for the people at home. Anyone with the link can open it, without signing in.">
        <div className="stack-s floatshare">
          <p className="small">It shows the route, the dates, who's going, each day's plan, the check-in plan, when to call for help and whom to call. Medical details, phone numbers and the rest of the trip stay out.</p>
          {link ? (
            <>
              <div className="float-url"><code>{floatUrl(link.token)}</code></div>
              <p className="muted small">Last updated {new Date(link.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. The page doesn't change by itself: update it after changing the plan.</p>
              <div className="row wrap">
                <button className="filled small" onClick={copy}>{copied ? 'Copied' : 'Copy the link'}</button>
                <a className="button outlined small" href={floatUrl(link.token)} target="_blank" rel="noreferrer">Open it</a>
                <button className="outlined small" disabled={busy} onClick={publish}>{busy ? 'Saving…' : 'Update it now'}</button>
                {leader && <button className="text-btn small" disabled={busy} onClick={stop}>Stop sharing</button>}
              </div>
            </>
          ) : (
            <div className="row wrap"><button className="filled" disabled={busy} onClick={publish}>{busy ? 'Making the link…' : 'Make the link'}</button></div>
          )}
          {!plan.overdue && <p className="warn small">Set "Call for help if we haven't checked in by" in the safety plan, so the people at home know when to act.</p>}
          {err && <p className="banner warn">{err}</p>}
        </div>
      </Dialog>
    </>
  );
}

/** The public page at #/float/<code>: no sign-in, read-only. */
export function FloatPlanPage({ token }: { token: string }) {
  const [state, setState] = useState<{ plan: FloatPlan | null; at?: string; by?: string; loading: boolean; err?: string }>({ plan: null, loading: true });
  useEffect(() => {
    const url = ((window as any).SRTP_CONFIG?.sheetUrl || '').trim();
    if (!url) { setState({ plan: null, loading: false, err: 'This copy of the planner isn\'t connected to the trip data.' }); return; }
    fetch(url + (url.includes('?') ? '&' : '?') + new URLSearchParams({ action: 'float', t: token }))
      .then((r) => r.json())
      .then((j) => setState({ plan: j.plan || null, at: j.updated_at, by: j.updated_by, loading: false }))
      .catch(() => setState({ plan: null, loading: false, err: 'Couldn\'t load the float plan. Check the connection and try again.' }));
  }, [token]);
  const p = state.plan;
  // The trip's colours and font on this page too (v0.202).
  useEffect(() => { if (p?.theme) applyTheme(p.theme); }, [p]);
  // The first number to call besides 911, then the rest (911 itself is said once, in the sentence).
  const calls = (p?.call || []).filter((c) => !/^\s*911\b/.test(c.phone || ''));
  return (
    <div className="page floatpage">
      {p?.theme?.banner && <div className="flp-banner" style={{ backgroundImage: `url("${imgUrl(p.theme.banner)}")`, backgroundPosition: posCss(p.theme.pos) }} aria-hidden="true" />}
      <header className="flp-head">{p?.theme?.logo ? <img src={imgUrl(p.theme.logo)} alt="" width={40} height={40} className="flp-logo" /> : <img src="./app-icon-192.png" alt="" width={40} height={40} />}<span>{p?.theme?.logo ? 'Float plan' : 'Split Rock Outdoors · Float plan'}</span></header>
      {state.loading ? <p className="muted">Loading…</p> : !p ? (
        <section className="card"><h2>Float plan not found</h2><p className="muted">{state.err || 'The link may have been stopped or replaced. Ask the trip leader for the current link.'}</p></section>
      ) : (
        <>
          <section className="card flp-main">
            <h1>{p.name}</h1>
            <p className="flp-sub">{p.kind} canoe trip · {p.river}{p.route ? `: ${p.route}` : ''}</p>
            <dl className="flp-dl">
              <dt>Dates</dt><dd>{p.dates || 'Not set'}</dd>
              {p.putIn && <><dt>Put-in</dt><dd>{p.putIn}{p.launch ? `, launching about ${p.launch} on day 1` : ''}</dd></>}
              {p.takeOut && <><dt>Take-out</dt><dd>{p.takeOut}</dd></>}
              <dt>Paddlers ({p.crew.length})</dt><dd>{p.crew.join(', ')}</dd>
            </dl>
          </section>
          <section className="card flp-alert">
            <h2>If you don't hear from us</h2>
            <dl className="flp-dl">
              <dt>Satellite messenger</dt><dd>{p.sat ? `${p.sat} carries it.` : 'Not set'}</dd>
              {p.checkIns && <><dt>Check-ins</dt><dd className="prewrap"><Linkify text={p.checkIns} /></dd></>}
              <dt>Call for help if no word by</dt><dd><strong>{p.overdue || 'Not set'}</strong></dd>
            </dl>
            <p>If that time passes with no word, call <strong>911</strong>{calls[0] ? <> and <strong>{calls[0].name}{calls[0].phone ? ` (${calls[0].phone})` : ''}</strong></> : null}. Tell them it's an overdue canoe trip and read them this page.</p>
            {calls.length > 1 && <ul className="flp-calls">{calls.slice(1).map((c) => <li key={c.name}><strong>{c.name}</strong>{c.phone ? ` · ${c.phone}` : ''}{c.detail ? <span className="muted"> · {c.detail}</span> : null}</li>)}</ul>}
          </section>
          <section className="card">
            <h2>Day by day</h2>
            <ol className="flp-days">{p.days.map((d) => <li key={d.label}><strong>{d.label}</strong><span>{d.text}</span></li>)}</ol>
          </section>
          {(p.emergency.length > 0 || p.hazards.length > 0 || p.windRules) && (
            <section className="card">
              <h2>Good to know</h2>
              <dl className="flp-dl">
                {p.hazards.length > 0 && <><dt>Hazards</dt><dd>{p.hazards.join(' · ')}</dd></>}
                {p.windRules && <><dt>Wind and crossings</dt><dd className="prewrap"><Linkify text={p.windRules} /></dd></>}
                {p.emergency.map((e) => <div key={e.label} className="flp-row"><dt>{e.label}</dt><dd className="prewrap"><Linkify text={e.text} /></dd></div>)}
              </dl>
            </section>
          )}
          <p className="muted small flp-foot">Last updated {state.at ? new Date(state.at).toLocaleString(undefined, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}{state.by ? ` by ${state.by}` : ''}. Made with the Split Rock Outdoors trip planner.</p>
        </>
      )}
    </div>
  );
}
