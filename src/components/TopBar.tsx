import { Avatar } from './Avatar';
import logoUrl from '../assets/logo.png';
import { useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { useOnline } from '../lib/store';

export function shareLink(tripId: string) {
  return `${location.origin}${location.pathname}#/trip/${tripId}`;
}

export function TopBar() {
  const { meta, store, tripId, people, me, setMe } = useTripCtx();
  const online = useOnline();
  const [copied, setCopied] = useState(false);
  const status = store.status === 'local' ? 'This device' : !online ? 'Offline: changes saved, will sync' : store.status === 'online' ? 'Live' : store.status === 'syncing' ? 'Syncing…' : 'Offline';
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
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <header className="topbar">
      <button className="ghost home" onClick={() => go('')} title="All trips">
        {'←'} <img className="brandlogo" src={logoUrl} alt="Split Rock Outdoors" />
      </button>
      <div className="title">
        <strong>{meta.name}</strong>
        <small className={'sync ' + (online ? store.status : 'offline')}>{status}</small>
      </div>
      {me && <Avatar name={people.find((p) => p.id === me)?.name} photo={(people.find((p) => p.id === me) as { photo?: string } | undefined)?.photo} size={30} />}
      <select className="me" value={me} onChange={(e) => setMe(e.target.value)} title="Who are you?">
        <option value="">I am…</option>
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <button className="crit-btn small" onClick={() => go(`trip/${tripId}/critical`)} title="Critical info: water level, weather, fire danger, emergency">
        ⚠️ <span className="hide-sm">Critical</span>
      </button>
      <button className="primary small" onClick={share}>
        {copied ? 'Link copied' : 'Share'}
      </button>
    </header>
  );
}
