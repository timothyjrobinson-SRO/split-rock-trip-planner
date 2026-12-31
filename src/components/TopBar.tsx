import { isFbStaff } from '../lib/feedback';
import { APP_VERSION } from '../version';
import { Avatar } from './Avatar';
// The same mark as the favicon and the installed app's icon (v0.98).
import logoUrl from '../assets/app-mark.png';
import { useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { useOnline, useTrip } from '../lib/store';
import { Menu } from './m3';
import { replayTour } from './Tour';
import { NotificationBell } from './Comments';
import { myProfileId, profileStore } from '../lib/profile';
import { OfflineDialog, openOffline } from './Offline';
import { imgUrl } from '../lib/safe';
import { getAppearance, isDark, setAppearance } from '../lib/theme';

export function shareLink(tripId: string) {
  return `${location.origin}${location.pathname}#/trip/${tripId}`;
}

/**
 * Top app bar: back, the trip name with its sync status, then three actions: critical info,
 * who you are on this trip (your avatar opens the picker), and an overflow menu.
 */
export function TopBar() {
  const { meta, store, tripId, people, me, setMe } = useTripCtx();
  const online = useOnline();
  const [toast, setToast] = useState('');
  const [mode, setMode] = useState(getAppearance);
  const status = store.status === 'local' ? 'Saved on this device' : !online ? 'Offline: will sync' : store.status === 'online' ? 'Data synced' : store.status === 'syncing' ? 'Data syncing…' : 'Offline: will sync';
  const mine = people.find((p) => p.id === me) as { id: string; name: string; photo?: string } | undefined;
  // Straight to the profile page itself (not the set-up form).
  const openProfile = () => { const id = myProfileId() || (mine as { profileId?: string } | undefined)?.profileId; go(id ? `profile/${id}` : 'profile'); };
  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(''), 2400); };
  const share = async () => {
    const url = shareLink(tripId);
    if (navigator.share) {
      try {
        await navigator.share({ title: meta.name, text: `Join our trip plan: ${meta.name}`, url });
        return;
      } catch {
        /* fall through to copy */
      }
    }
    await navigator.clipboard?.writeText(url);
    flash('Trip link copied');
  };
  return (
    <header className="topbar">
      <button type="button" className="ghost home" onClick={() => go('')} aria-label="All trips">
        {'←'} <img className={'brandlogo' + (meta.theme?.logo ? ' own' : '')} src={(meta.theme?.logo && imgUrl(meta.theme.logo)) || logoUrl} alt="" />
      </button>
      <div className="title">
        <button type="button" className="title-link" onClick={() => go(`trip/${tripId}/home`)} aria-label={`${meta.name}: trip home`}><strong>{meta.name}</strong></button>
      </div>
      <span className={'syncstate ' + (online ? store.status : 'offline')} role="status" aria-live="polite"><span className="syncdot" aria-hidden="true" />{status}</span>
      {/* v0.187: the app version, quietly, beside the sync status. */}
      <span className="topver" title="App version">v{APP_VERSION}</span>
      <NotificationBell />
      {mine ? (
        // Your photo opens your profile (v0.69); switching to someone else is gone.
        <button type="button" className="icon-btn me-btn" aria-label="My profile" title="My profile" onClick={openProfile}>
          <Avatar name={mine.name} photo={mine.photo} size={32} />
        </button>
      ) : (
        <Menu
          label="Who are you on this trip?"
          className="icon-btn me-btn unknown"
          icon={<span className="me-q">I am…</span>}
          items={people.map((p) => ({ icon: '', label: p.name, onSelect: () => setMe(p.id) }))}
        />
      )}
      <Menu label="Trip actions" className="icon-btn more-btn" icon={<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="5" r="2" fill="currentColor" /><circle cx="12" cy="12" r="2" fill="currentColor" /><circle cx="12" cy="19" r="2" fill="currentColor" /></svg>} items={[
        { icon: '🔗', label: 'Share the trip link', onSelect: share },
        { icon: '👤', label: 'My profile', onSelect: openProfile },
        { icon: '🧰', label: 'My gear shed', onSelect: () => go('gear-library') },
        { icon: '⬇', label: 'Get ready for offline', onSelect: openOffline },
        { icon: '🖨', label: 'Print the trip book', onSelect: () => go(`trip/${tripId}/book`) },
        { icon: '🌓', label: `Appearance: ${({ auto: 'match my device', light: 'light', dark: 'dark' } as const)[mode]}`, onSelect: () => { const next = mode === 'auto' ? (isDark() ? 'light' : 'dark') : mode === 'light' ? 'dark' : 'auto'; setAppearance(next); setMode(next); } },
        { icon: '💡', label: 'Show the tour again', onSelect: () => { go(`trip/${tripId}/home`); setTimeout(replayTour, 500); } },
        ...(isFbStaff() ? [{ icon: '💬', label: 'Ideas & bugs', onSelect: () => window.open(location.href.split('#')[0] + '#/feedback', '_blank', 'noopener') }] : []),
        { icon: '🏠', label: 'All trips', onSelect: () => go('') },
      ]} />
      {toast && <div className="snackbar" role="status">{toast}</div>}
      <OfflineDialog />
    </header>
  );
}

/**
 * The right-hand end of the top bar on pages outside a trip (v0.191): profile, gear shed, boats.
 * The same pieces as in a trip: sync status (of your profile), the version, your photo (opens your
 * profile) and the ⋮ menu.
 */
export function AppBarActions() {
  const ps = useTrip(profileStore());
  const online = useOnline();
  const st = profileStore().status;
  const pid = myProfileId();
  const me = pid ? ps.get<{ name?: string; photo?: string }>('profile', pid) : undefined;
  const status = st === 'local' ? 'Saved on this device' : !online ? 'Offline: will sync' : st === 'online' ? 'Data synced' : st === 'syncing' ? 'Data syncing…' : 'Offline: will sync';
  const openProfile = () => go(pid ? `profile/${pid}` : 'profile');
  return (
    <>
      <span className={'syncstate ' + (online ? st : 'offline')} role="status" aria-live="polite"><span className="syncdot" aria-hidden="true" />{status}</span>
      <span className="topver" title="App version">v{APP_VERSION}</span>
      <button type="button" className="icon-btn me-btn" aria-label="My profile" title="My profile" onClick={openProfile}>
        <Avatar name={me?.name || 'Me'} photo={me?.photo} size={32} />
      </button>
      <Menu label="Menu" className="icon-btn more-btn" icon={<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="5" r="2" fill="currentColor" /><circle cx="12" cy="12" r="2" fill="currentColor" /><circle cx="12" cy="19" r="2" fill="currentColor" /></svg>} items={[
        { icon: '👤', label: 'My profile', onSelect: openProfile },
        { icon: '🧰', label: 'My gear shed', onSelect: () => go('gear-library') },
        { icon: '🛶', label: 'My boats', onSelect: () => go('boats') },
        ...(isFbStaff() ? [{ icon: '💬', label: 'Ideas & bugs', onSelect: () => window.open(location.href.split('#')[0] + '#/feedback', '_blank', 'noopener') }] : []),
        { icon: '🏠', label: 'All trips', onSelect: () => go('') },
      ]} />
    </>
  );
}
