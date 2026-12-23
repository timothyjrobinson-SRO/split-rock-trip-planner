import { Avatar } from './Avatar';
import logoUrl from '../assets/logo.png';
import { useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { useOnline } from '../lib/store';
import { Menu } from './m3';
import { NotificationBell } from './Comments';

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
  const status = store.status === 'local' ? 'Saved on this device' : !online ? 'Offline: will sync' : store.status === 'online' ? 'Data synced' : store.status === 'syncing' ? 'Data syncing…' : 'Offline: will sync';
  const mine = people.find((p) => p.id === me) as { id: string; name: string; photo?: string } | undefined;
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
        {'←'} <img className="brandlogo" src={logoUrl} alt="" />
      </button>
      <div className="title">
        <button type="button" className="title-link" onClick={() => go(`trip/${tripId}/home`)} aria-label={`${meta.name}: trip home`}><strong>{meta.name}</strong></button>
      </div>
      <span className={'syncstate ' + (online ? store.status : 'offline')} role="status" aria-live="polite"><span className="syncdot" aria-hidden="true" />{status}</span>
      <NotificationBell />
      <Menu
        label={mine ? `You are ${mine.name}. Change who you are` : 'Who are you on this trip?'}
        className={'icon-btn me-btn' + (mine ? '' : ' unknown')}
        icon={mine ? <Avatar name={mine.name} photo={mine.photo} size={32} /> : <span className="me-q">I am…</span>}
        items={[
          ...people.map((p) => ({ icon: p.id === me ? '✓' : '', label: p.name, onSelect: () => setMe(p.id) })),
          { icon: '', label: 'Not on the list', onSelect: () => setMe(''), hidden: !me },
        ]}
      />
      <Menu label="Trip actions" className="icon-btn more-btn" icon={<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="5" r="2" fill="currentColor" /><circle cx="12" cy="12" r="2" fill="currentColor" /><circle cx="12" cy="19" r="2" fill="currentColor" /></svg>} items={[
        { icon: '🔗', label: 'Share the trip link', onSelect: share },
        { icon: '⚠', label: 'Critical info: water, weather, fire, emergency', onSelect: () => go(`trip/${tripId}/critical`) },
        { icon: '👤', label: 'My profile', onSelect: () => go('profile') },
        { icon: '🏠', label: 'All trips', onSelect: () => go('') },
      ]} />
      {toast && <div className="snackbar" role="status">{toast}</div>}
    </header>
  );
}
