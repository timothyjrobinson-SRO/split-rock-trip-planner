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
  const status = store.status === 'local' ? 'This device' : !online ? 'Offline: changes saved, will sync' : store.status === 'online' ? 'Live' : store.status === 'syncing' ? 'Syncing…' : 'Offline';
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
        <strong>{meta.name}</strong>
        <small className={'sync ' + (online ? store.status : 'offline')}>{status}</small>
      </div>
      <NotificationBell />
      <button type="button" className="icon-btn crit-icon" onClick={() => go(`trip/${tripId}/critical`)} aria-label="Critical info: water level, weather, fire danger, emergency" title="Critical info">⚠️</button>
      <Menu
        label={mine ? `You are ${mine.name}. Change who you are` : 'Who are you on this trip?'}
        className={'icon-btn me-btn' + (mine ? '' : ' unknown')}
        icon={mine ? <Avatar name={mine.name} photo={mine.photo} size={32} /> : <span className="me-q">I am…</span>}
        items={[
          ...people.map((p) => ({ icon: p.id === me ? '✓' : '', label: p.name, onSelect: () => setMe(p.id) })),
          { icon: '', label: 'Not on the list', onSelect: () => setMe(''), hidden: !me },
        ]}
      />
      <Menu label="Trip actions" items={[
        { icon: '🔗', label: 'Share the trip link', onSelect: share },
        { icon: '⚠️', label: 'Critical info: water, weather, fire, emergency', onSelect: () => go(`trip/${tripId}/critical`) },
        { icon: '👤', label: 'My profile', onSelect: () => go('profile') },
        { icon: '🏠', label: 'All trips', onSelect: () => go('') },
      ]} />
      {toast && <div className="snackbar" role="status">{toast}</div>}
    </header>
  );
}
