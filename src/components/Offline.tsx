import { useEffect, useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { getStore, isShared, useOnline } from '../lib/store';
import { keep, fetchFire } from '../lib/live';
import { fetchGauge, fetchWeather } from '../pages/Conditions';
import { usePoint } from '../pages/Dashboard';
import { useTripInfo } from '../pages/TripInfo';
import { Dialog } from './m3';
import { askToKeep, offlineStatus, prepareOffline, savedCount, tripDriveIds, tripPhotoUrls, warmFonts, warmUrls, type OfflineStatus, type Progress } from '../lib/offlineFiles';


/**
 * "Get this trip ready for offline" (v0.83). One button, pressed on wifi before leaving, that
 * saves the trip's Drive files (photos, uploaded maps, PDFs, receipts, crew photos) and the
 * map along the route onto this device. It opens from the trip's ⋮ menu and from the
 * Offline card on the trip home page.
 */

export const openOffline = () => window.dispatchEvent(new Event('srtp:openOffline'));

const mb = (b: number) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`);
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** What's on this device for the trip, kept fresh as files are saved. */
export function useOfflineState() {
  const { tripId, riverStore } = useTripCtx();
  const [st, setSt] = useState<OfflineStatus | null>(() => offlineStatus(tripId));
  const [count, setCount] = useState({ have: 0, all: 0, bytes: 0 });
  useEffect(() => {
    const f = async () => {
      setSt(offlineStatus(tripId));
      const ids = tripDriveIds(tripId, riverStore.tripId);
      const { n, bytes } = await savedCount(ids);
      setCount({ have: n, all: ids.length, bytes });
    };
    f();
    window.addEventListener('srtp:offline', f);
    window.addEventListener('srtp:files', f);
    return () => { window.removeEventListener('srtp:offline', f); window.removeEventListener('srtp:files', f); };
  }, [tripId, riverStore.tripId]);
  return { st, ...count };
}

export function OfflineDialog() {
  const { tripId, riverStore, route, river } = useTripCtx();
  const pt = usePoint();
  const { info } = useTripInfo();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const [maps, setMaps] = useState<{ SRO: boolean; Satellite: boolean }>({ SRO: true, Satellite: false });
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState<Progress | null>(null);
  const [result, setResult] = useState<OfflineStatus | null>(null);
  const { st, have, all, bytes } = useOfflineState();
  useEffect(() => {
    const f = () => { setOpen(true); setResult(null); setProg(null); };
    window.addEventListener('srtp:openOffline', f);
    return () => window.removeEventListener('srtp:openOffline', f);
  }, []);
  const installed = 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;
  const hasLine = !!route.line?.length;

  const run = async () => {
    setBusy(true); setResult(null);
    await askToKeep();
    // v0.127: first bring this device's copy of everything up to date (trip, river map pins, crew
    // profiles, the recipe library and the leaders' defaults), send anything waiting to go up, and
    // keep the latest weather, water level and fire danger, the fonts and the crew's photos.
    setProg({ step: 'data', done: 0, all: 4, failed: 0 });
    await Promise.allSettled([tripId, riverStore.tripId, 'profiles', 'library', 'defaults'].map((id) => getStore(id).pull()));
    setProg({ step: 'data', done: 1, all: 4, failed: 0 });
    const k = `${pt[0].toFixed(2)},${pt[1].toFixed(2)}`;
    const st = (info.gaugeId || river.gauge.stationId || '').trim();
    await Promise.allSettled([
      fetchWeather(pt).then((d) => keep('wx:' + k, d)),
      fetchWeather(river.weatherPoint).then((d) => keep('wx:' + river.id, d)),
      fetchFire(pt).then((d) => keep('fire:' + k, d)),
      fetchFire(river.weatherPoint).then((d) => keep('fire:' + river.id, d)),
      ...(st ? [fetchGauge(st).then((d) => keep('gauge:' + st, d))] : []),
      ...(river.gauge.stationId && river.gauge.stationId !== st ? [fetchGauge(river.gauge.stationId).then((d) => keep('gauge:' + river.gauge.stationId, d))] : []),
    ]);
    setProg({ step: 'data', done: 2, all: 4, failed: 0 });
    await warmFonts();
    setProg({ step: 'data', done: 3, all: 4, failed: 0 });
    await warmUrls(tripPhotoUrls(tripId, riverStore.tripId));
    const wanted = (Object.keys(maps) as (keyof typeof maps)[]).filter((k) => maps[k]);
    const last = await prepareOffline(tripId, { riverId: riverStore.tripId, line: hasLine ? route.line : undefined, maps: wanted }, setProg);
    setResult(last); setBusy(false); setProg(null);
  };

  return (
    <Dialog open={open} onClose={() => !busy && setOpen(false)} title="Get this trip ready for offline" closeX={!busy}
      supporting="Do this on wifi before you leave. Everything for this trip is saved on this device, so it works on the river with no signal."
      footer={<>
        <span className="spacer" />
        {!busy && <button className="text-btn" onClick={() => setOpen(false)}>{result ? 'Done' : 'Not now'}</button>}
        {!result && <button className="filled" disabled={busy || !online || !isShared} onClick={run}>{busy ? 'Saving…' : st ? 'Update the offline copy' : 'Save for offline'}</button>}
      </>}>
      <div className="offline-dlg">
        <ul className="offline-list">
          <li><span className="ok-dot" aria-hidden="true" />Trip plans, menu, recipes, gear, roster and notes <span className="muted small">— kept on this device and brought up to date when you save</span></li>
          <li><span className={'ok-dot' + (st ? '' : ' todo')} aria-hidden="true" />Latest weather, water level and fire danger <span className="muted small">— {st ? 'as of the last save' : 'saved when you press Save'}</span></li>
          <li><span className={'ok-dot' + (all && have >= all ? '' : ' todo')} aria-hidden="true" />Photos, uploaded maps, PDFs and receipts <span className="muted small">— {all ? `${have} of ${all} saved${bytes ? `, ${mb(bytes)}` : ''}` : 'none in this trip yet'}</span></li>
          <li><span className={'ok-dot' + (st?.tiles ? '' : ' todo')} aria-hidden="true" />Map along the route <span className="muted small">— {!hasLine ? 'no route line on the map yet' : st?.tiles ? 'saved' : 'not saved yet'}</span></li>
        </ul>
        {hasLine && !busy && !result && (
          <fieldset className="offline-maps">
            <legend className="field-label">Map styles to save</legend>
            {(['SRO', 'Satellite'] as const).map((k) => (
              <label key={k} className="check"><input type="checkbox" checked={maps[k]} onChange={(e) => setMaps({ ...maps, [k]: e.target.checked })} /> {k === 'SRO' ? 'Map' : 'Satellite'}</label>
            ))}
          </fieldset>
        )}
        {busy && prog && (
          <div className="offline-prog" role="status">
            <p>{prog.step === 'data' ? 'Getting the latest trip details, conditions and photos…' : prog.step === 'files' ? `Saving files: ${prog.done} of ${prog.all}` : `Saving the map: ${prog.done} of ${prog.all} pieces`}</p>
            <progress max={prog.all || 1} value={prog.done} />
            <p className="muted small">Keep the app open until this finishes.</p>
          </div>
        )}
        {result && (
          <div className={'banner ' + (result.missing || result.tilesFailed ? 'warn' : 'ok')} role="status">
            {result.missing || result.tilesFailed ? (
              <>Mostly ready. {result.missing ? `${result.missing} file${result.missing === 1 ? '' : 's'} could not be saved (usually links to files outside the planner). ` : ''}{result.tilesFailed ? `Map: ${result.tilesFailed}` : ''}</>
            ) : <>Ready for offline. {result.files} file{result.files === 1 ? '' : 's'} ({mb(result.bytes)}){result.tiles ? ' and the route map' : ''} saved on this device.</>}
          </div>
        )}
        {!online && <p className="banner warn">You're offline right now. Connect to wifi to save the trip.</p>}
        {!isShared && <p className="muted small">The example trip keeps everything on this device already.</p>}
        {!installed && <p className="muted small">Install the planner on your home screen first (Share › Add to Home Screen on iPhone and iPad). Saved files can be cleared from a browser tab that isn't used for a while.</p>}
        {st && !result && <p className="muted small">Last saved {when(st.at)}. Press again after new photos or maps are added: only the new ones download.</p>}
      </div>
    </Dialog>
  );
}

/** Trip home card (v0.83): whether this device is ready to go without signal. */
export function OfflineCardBody() {
  const { st, have, all, bytes } = useOfflineState();
  const ready = !!st && have >= all;
  return (
    <div className="offline-card">
      <p>{ready ? <>Ready: {have} file{have === 1 ? '' : 's'}{bytes ? ` (${mb(bytes)})` : ''}{st?.tiles ? ' and the route map' : ''} saved on this device, {when(st!.at)}.</>
        : st ? <>{all - have} new file{all - have === 1 ? '' : 's'} since you last saved the trip for offline.</>
        : <>This device isn't ready for the river yet. Save the trip's photos, maps and PDFs while you have wifi.</>}</p>
      <button className={ready ? 'outlined small' : 'filled small'} onClick={openOffline}>{ready ? 'Update' : 'Get ready for offline'}</button>
    </div>
  );
}
