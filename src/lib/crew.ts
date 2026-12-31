/**
 * Adding and removing paddlers at any time. A paddler's id is used across the whole trip (boats, tents,
 * travel, gear, menu jobs), so removing someone clears them from every part of the plan, and adding
 * someone makes them show up everywhere that lists the crew.
 */
import type { getStore } from './store';

type Store = ReturnType<typeof getStore>;

export function addPaddler(store: Store, p: { name: string; email?: string; phone?: string }) {
  const id = store.add('person', { name: p.name.trim(), email: p.email?.trim() || '', phone: p.phone?.trim() || '', committed: true });
  syncHeadcount(store);
  return id;
}

export function syncHeadcount(store: Store) {
  store.patch('meta', 'trip', { headcount: store.list('person').length });
}

export function removePaddler(store: Store, id: string) {
  const strip = <T extends { id: string }>(kind: string, f: (x: T & Record<string, any>) => Record<string, unknown> | null | 'remove') => {
    for (const x of store.list<T & Record<string, any>>(kind)) {
      const r = f(x);
      if (r === 'remove') store.remove(kind, x.id);
      else if (r) store.patch(kind, x.id, r);
    }
  };
  for (const kind of ['travel', 'postTravel', 'boatAns', 'boatSeats', 'boatLoad', 'invite']) if (store.get(kind, id)) store.remove(kind, id);
  strip('boatSeats', (o) => (Object.entries(o).some(([k, v]) => k !== 'id' && v === id) ? Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'id').map(([k, v]) => [k, v === id ? undefined : v])) : null));
  strip('gearStatus', (g) => (g.personId === id ? 'remove' : null));
  strip('boat', (b) => (b.ownerId === id ? 'remove' : null));
  strip('meal', (m) => (m.cooks?.includes(id) ? { cooks: m.cooks.filter((c: string) => c !== id) } : null));
  for (const kind of ['task', 'shop', 'shopExtra']) strip(kind, (t) => (t.assignee === id ? { assignee: '' } : null));
  // v0.203.2: tasks can have several people.
  strip('task', (t) => (Array.isArray(t.assignees) && t.assignees.includes(id) ? { assignees: t.assignees.filter((x: string) => x !== id) } : null));
  for (const kind of ['snack', 'pantry']) strip(kind, (t) => (t.by === id ? { by: '' } : null));
  strip('permit', (t) => (t.holder === id ? { holder: '' } : null));
  strip('stop', (s) => (Array.isArray(s.for) && s.for.includes(id) ? { for: s.for.filter((x: string) => x !== id) } : null));
  // Their children and dogs leave with them.
  strip('child', (c) => (c.guardian === id ? 'remove' : null));
  strip('dog', (d) => (d.owner === id ? 'remove' : null));
  strip('tentReq', (r) => (r.who === id ? 'remove' : null));
  // Tents: out of their spot; their tent passes to whoever else is in it, or goes.
  strip('tent', (t) => {
    if (!t.occupants?.includes(id) && t.ownerId !== id) return null;
    const occ = (t.occupants || []).filter((o: string) => o !== id);
    if (t.ownerId === id) return occ.length ? { ownerId: occ[0], occupants: occ } : 'remove';
    return { occupants: occ };
  });
  const poll = store.get<{ votes?: Record<string, unknown> }>('poll', 'dates');
  if (poll?.votes?.[id]) { const votes = { ...poll.votes }; delete votes[id]; store.put('poll', 'dates', { ...poll, votes }); }
  const setup = store.get<Record<string, any>>('itin', 'setup');
  if (setup?.satDevice === id) store.put('itin', 'setup', { ...setup, satDevice: '' });
  store.remove('person', id);
  syncHeadcount(store);
}

/** "Create my profile" for someone on the crew without one: the trip links it to them when they come back. */
export function startProfileFor(tripId: string, person: { id: string; name: string; email?: string; phone?: string }) {
  sessionStorage.setItem('srtp:returnTo', `trip/${tripId}/deckplate`);
  sessionStorage.setItem('srtp:linkPerson', JSON.stringify({ tripId, personId: person.id }));
  sessionStorage.setItem('srtp:prefill', JSON.stringify({ name: person.name, email: person.email || '', phone: person.phone || '' }));
}

/**
 * Two crew entries for one paddler (v0.194.1). It happened when a device opened a trip before it had
 * heard back from the Sheet: it didn't see the paddler's entry yet and made a new one. This folds the
 * extra entry into the first: answers, ticks and mentions move across (the newer copy wins where both
 * have one), then the extra entry goes. Which entry stays is decided the same way on every device: the
 * one their invitation names, then the trip planner's, then the one with an answer on coming, then the
 * lowest id. Returns how many extra entries were folded in.
 */
export function mergeDuplicatePeople(store: Store, plannerId?: string): number {
  const people = store.list<{ profileId?: string; rsvp?: string }>('person').filter((p) => p.profileId);
  const byProfile = new Map<string, typeof people>();
  for (const p of people) byProfile.set(p.profileId!, [...(byProfile.get(p.profileId!) || []), p]);
  const joined = new Set(store.list<{ personId?: string; status?: string }>('invite').filter((i) => i.status === 'joined').map((i) => i.personId));
  let merged = 0;
  for (const group of byProfile.values()) {
    if (group.length < 2) continue;
    const rank = (p: (typeof group)[0]) => (joined.has(p.id) ? 0 : p.id === plannerId ? 1 : p.rsvp ? 2 : 3);
    const [keep, ...extras] = [...group].sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
    for (const dup of extras) {
      const swap = (v: unknown) => JSON.parse(JSON.stringify(v).split(dup.id).join(keep.id));
      for (const rec of store.recent(1e9)) {
        if (rec.deleted || (rec.kind === 'person' && rec.id === dup.id)) continue;
        if (rec.id.includes(dup.id)) {
          const newId = rec.id.split(dup.id).join(keep.id);
          const there = store.list<object>(rec.kind).find((x) => x.id === newId);
          if (!there || there._rec.updated_at < rec.updated_at) store.put(rec.kind, newId, swap(rec.data));
          store.remove(rec.kind, rec.id);
        } else if (JSON.stringify(rec.data).includes(dup.id)) {
          store.put(rec.kind, rec.id, swap(rec.data));
        }
      }
      store.remove('person', dup.id);
      merged++;
    }
  }
  if (merged) syncHeadcount(store);
  return merged;
}
