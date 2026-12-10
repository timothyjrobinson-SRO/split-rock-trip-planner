import logoUrl from '../assets/logo.png';
import { MY_GEAR } from '../data/myGear';
import { emergencyText, missingCore, trainingList, type Profile } from '../lib/profile';
import { Avatar } from './Avatar';
import { boatTitle } from './Fleet';

/** Member number from the profile id, e.g. SR-4F2A-91C0. */
export const memberNo = (id: string) => `SR-${id.slice(0, 4).toUpperCase()}-${id.slice(4, 8).toUpperCase()}`;

/**
 * The paddler card: a library-card style summary of a profile. Medical details are never on it;
 * the emergency contact shows only as "on file".
 */
export function ProfileCard({ id, p, compact }: { id: string; p: Profile; compact?: boolean }) {
  const certs = trainingList(p).flatMap((g) => g.items);
  const current = certs.filter((c) => !c.expired);
  const gearYes = MY_GEAR.filter((g) => p.myGear?.[g.id] === 'yes');
  const left = missingCore(p).length;
  const since = (p.created || p.savedAt || p.updated || '').slice(0, 4);
  return (
    <div className={'paddlercard' + (compact ? ' compact' : '')} role="group" aria-label={`Paddler card for ${p.name}`}>
      <div className="pc-head">
        <img src={logoUrl} alt="" />
        <div><strong>Split Rock Outdoors</strong><span>Paddler Card</span></div>
        <span className={'pc-status ' + (left ? 'todo' : 'ok')}>{left ? `${left} to finish` : 'Trip ready'}</span>
      </div>
      <div className="pc-body">
        <div className="pc-photo"><Avatar name={p.name} photo={p.photo} size={compact ? 64 : 92} /></div>
        <div className="pc-main">
          <div className="pc-name">{p.name}</div>
          {since && <div className="pc-meta">Member since {since}</div>}
          <dl className="pc-fields">
            {p.side && <><dt>Side</dt><dd>{p.side}</dd></>}
            {!compact && <><dt>Training</dt><dd>{current.length ? current.slice(0, 5).map((c) => c.label).join(', ') + (current.length > 5 ? ` +${current.length - 5} more` : '') : 'None listed'}{certs.length > current.length ? <span className="muted"> ({certs.length - current.length} expired)</span> : null}</dd></>}
            {!compact && <><dt>Gear</dt><dd>{p.myGear ? `${gearYes.length} of ${MY_GEAR.length} whitewater items${p.myGear.pfd === 'yes' && p.rescuePfd === 'yes' ? ' · rescue PFD' : ''}` : 'Not filled in'}</dd></>}
            {!compact && <><dt>Fleet</dt><dd>{p.fleet?.length ? p.fleet.map((b) => boatTitle(p.name, b)).join(', ') : 'No boats'}</dd></>}
            <dt>Trips</dt><dd>{(p.trips || []).length}</dd>
            {!compact && <><dt>Emergency</dt><dd>{emergencyText(p) ? 'Contact on file ✓' : <span className="warn">No contact yet</span>}</dd></>}
          </dl>
        </div>
      </div>
      <svg className="pc-waves" aria-hidden="true" viewBox="0 0 400 28" preserveAspectRatio="none">
        <path d="M0 12 Q 25 2 50 12 T 100 12 T 150 12 T 200 12 T 250 12 T 300 12 T 350 12 T 400 12" />
        <path d="M0 22 Q 25 12 50 22 T 100 22 T 150 22 T 200 22 T 250 22 T 300 22 T 350 22 T 400 22" />
      </svg>
    </div>
  );
}
