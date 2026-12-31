import { useEffect } from 'react';
import { useTrip } from '../lib/store';
import { mergeDuplicatePeople, startProfileFor } from '../lib/crew';
import { importProfileIntoTrip, missingCore, myProfileId, profileStore, type Profile } from '../lib/profile';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { authOn } from '../lib/auth';
import { useMyRole } from '../lib/membership';

/** Shown until this device knows who you are on the trip. Joining = importing your profile. */
export function JoinBanner({ visible = true }: { visible?: boolean }) {
  const { me, store, setMe, tripId, meta, river, people } = useTripCtx();
  const ps = useTrip(profileStore());
  const pid = myProfileId();
  const prof = pid ? ps.get<Profile>('profile', pid) : undefined;
  const meP = people.find((p) => p.id === me) as (typeof people)[0] & { profileId?: string } | undefined;
  const toProfile = () => { if (meP && !meP.profileId) startProfileFor(tripId, meP as { id: string; name: string }); else sessionStorage.setItem('srtp:returnTo', `trip/${tripId}/deckplate`); go('profile'); };
  const incomplete = prof ? missingCore(prof).length : 0;
  // Back from making a profile for a crew entry the planner added: link it and bring the details in.
  useEffect(() => {
    let link: { tripId?: string; personId?: string } = {};
    try { link = JSON.parse(sessionStorage.getItem('srtp:linkPerson') || '{}'); } catch { /* ignore */ }
    if (link.tripId !== tripId || !link.personId || !prof || incomplete) return;
    const person = store.get<{ profileId?: string }>('person', link.personId);
    sessionStorage.removeItem('srtp:linkPerson');
    if (!person || person.profileId) return;
    store.patch('person', link.personId, { profileId: pid, invited: false, placeholder: false });
    importProfileIntoTrip(store, pid, prof, { id: tripId, name: meta.name, river: river.name, dates: meta.startDate });
    setMe(link.personId);
  }, [prof, incomplete, tripId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Google accounts on: an approved member (or leader) goes onto the crew list straight away,
  // with whatever their profile has so far; the profile nudge reminds them to finish it.
  const role = useMyRole(tripId);
  // v0.194.1: only once this device has heard back from the Sheet; before that it may not see the
  // paddler's entry yet and would make a second one. Any second entries made before this are folded in.
  const pulled = store.pulledOnce;
  useEffect(() => {
    if (!pulled) return;
    if (!store.readOnly && mergeDuplicatePeople(store, meta.plannerId)) return; // the list changed; this runs again
    if (!authOn || !(role === 'leader' || role === 'editor' || role === 'member') || !prof || meP) return;
    const onList = people.find((p) => (p as { profileId?: string }).profileId === pid);
    if (onList) { setMe(onList.id); return; }
    const id = importProfileIntoTrip(store, pid, prof, { id: tripId, name: meta.name, river: river.name, dates: meta.startDate });
    setMe(id);
  }, [pulled, role, !!prof, !!meP, people.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!visible) return null;
  // On the roster as a leader-added entry (no profile): link it to my profile, or ask for one.
  if (meP && !meP.profileId) {
    return (
      <div className="banner join">
        <span>You're viewing as <strong>{meP.name}</strong>, who was added without a profile. {prof && !incomplete ? 'Link your profile and the trip fills in your details.' : 'Make your profile (about five minutes) and the trip fills in your details: skills, boats, gear, medical needs.'}</span>
        {prof && !incomplete ? (
          <button className="primary small" onClick={() => { store.patch('person', meP.id, { profileId: pid, invited: false, placeholder: false }); importProfileIntoTrip(store, pid, prof, { id: tripId, name: meta.name, river: river.name, dates: meta.startDate }); }}>That's me: link my profile</button>
        ) : (
          <button className="primary small" onClick={toProfile}>{prof ? `Finish my profile (${incomplete} left)` : 'Create my profile'}</button>
        )}
      </div>
    );
  }
  if (meP) return null;
  const onRoster = prof && people.find((p: any) => p.profileId === pid);
  const join = () => {
    if (!prof) return;
    if (incomplete) return toProfile();
    const id = importProfileIntoTrip(store, pid, prof, { id: tripId, name: meta.name, river: river.name, dates: meta.startDate });
    if (!(store.get<any>('meta', 'trip') || {}).plannerId) store.patch('meta', 'trip', { plannerId: id });
    setMe(id);
  };
  return (
    <div className="banner join">
      {prof ? (
        onRoster ? (
          <>
            <span>You're on this trip as <strong>{onRoster.name}</strong>.</span>
            <button className="primary small" onClick={() => setMe(onRoster.id)}>That's me</button>
          </>
        ) : (
          <>
            <span>Join <strong>{meta.name}</strong> as <strong>{prof.name}</strong>? Your profile (skills, training, gear, and medical details for the trip only) is added to the crew.</span>
            <button className="primary small" onClick={join}>{incomplete ? `Finish my profile first (${incomplete} left)` : 'Join with my profile'}</button>
          </>
        )
      ) : (
        <>
          <span>New here? You need a paddler profile to join this trip.</span>
          <button className="primary small" onClick={() => { sessionStorage.setItem('srtp:returnTo', `trip/${tripId}/deckplate`); go('profile'); }}>Create profile</button>
        </>
      )}
      <span className="muted small">Already on the roster without a profile? Pick your name under “I am…” at the top.</span>
    </div>
  );
}
