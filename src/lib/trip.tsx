import { mergeInvitedPlaceholders, profileStore } from './profile';
import { registerPhoto } from '../components/Avatar';
import { createContext, useContext, useEffect, useMemo } from 'react';
import { customRiver, riverById, type River, type Route } from '../data/rivers';
import { getStore, useTrip, type TripStore } from './store';
import { applyTheme, type ThemeChoice } from './theme';

export type Meta = {
  name: string; riverId: string; routeId: string; startDate: string; days: number; slots: string[];
  /** A destination typed in by hand (riverId 'custom', v0.42). */
  customRiver?: string; customPutIn?: string; customTakeOut?: string;
  // From Plan a Trip (v0.6)
  plannerId?: string;
  paddling?: 'Flat Water' | 'Whitewater';
  tripType?: 'Day Trip' | 'Base Camping' | 'Expedition';
  hasDate?: 'yes' | 'no' | '';
  putInId?: string;
  takeOutId?: string;
  travelBefore?: number;
  travelAfter?: number;
  headcount?: number;
  children?: 'yes' | 'no' | '';
  dogs?: 'yes' | 'no' | '';
  draft?: boolean;
  /** The trip photo (v0.23), shown on the trip home page and the landing page. */
  cover?: string;
  tents?: "shared" | "individual";
  /** The trip's look (v0.201): its two colours and the picture behind the home page header. */
  theme?: TripTheme;
};
export type TripTheme = ThemeChoice & {
  /** Behind the header: the trip photo blurred, the river map, a picture of its own, or nothing. */
  banner?: 'photo' | 'map' | 'image' | 'none';
  bannerImg?: string;
  /** How much white to wash over a banner picture, 0 to 1. Unset: worked out from the picture. */
  wash?: number;
  autoWash?: number;
  /** Which part of the banner (or blurred photo) shows: the point to keep in view, in % across and down. */
  bannerPos?: { x: number; y: number };
  /** The group's own logo (v0.202), shown in the top bar in place of the SRO one. */
  logo?: string;
};
export type Person = { id: string; name: string; phone?: string; role?: string };

type Ctx = {
  tripId: string;
  store: TripStore;
  riverStore: TripStore; // shared across all trips on this river (rapids, campsites, photos)
  meta: Meta;
  river: River;
  route: Route;
  people: Person[];
  me: string;
  setMe: (id: string) => void;
  nameOf: (id?: string) => string;
};

const TripContext = createContext<Ctx | null>(null);
export const useTripCtx = () => useContext(TripContext)!;

export function TripProvider({ tripId, children }: { tripId: string; children: React.ReactNode }) {
  const store = useTrip(getStore(tripId));
  const meta = store.get<Meta>('meta', 'trip') || { name: 'Loading trip…', riverId: 'petawawa', routeId: 'travers-mcmanus', startDate: '', days: 4, slots: ['Breakfast', 'Lunch', 'Supper', 'Dessert'] };
  const river = meta.riverId === 'custom' ? customRiver(meta.customRiver, meta.customPutIn, meta.customTakeOut) : riverById(meta.riverId);
  const riverStore = useTrip(getStore('river:' + river.id));
  const route = river.routes.find((r) => r.id === meta.routeId) || river.routes[0];
  // The trip's colours (v0.201) for as long as it's open; SRO's again on the way out.
  const themeKey = `${meta.theme?.primary || ''}/${meta.theme?.secondary || ''}/${meta.theme?.font || ''}`;
  useEffect(() => { applyTheme(meta.theme); return () => applyTheme(null); }, [themeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // The Missinaibi train is the VIA train, not the Budd car (that's the Spanish): fix older trips (v0.44).
  useEffect(() => {
    if (meta.riverId !== 'missinaibi') return;
    const fix = (t: string) => t.replace(/VIA Rail Budd car/g, 'VIA Rail train').replace(/VIA Budd car/g, 'VIA Rail').replace(/Budd car/g, 'VIA train');
    for (const kind of ['itin', 'section', 'meta', 'tlEdit', 'tlEvent']) {
      for (const r of store.list<Record<string, unknown>>(kind)) {
        const { id, _rec, ...data } = r as Record<string, unknown> & { id: string; _rec: unknown };
        void _rec;
        const txt = JSON.stringify(data);
        if (/Budd/.test(txt)) store.put(kind, id, JSON.parse(fix(txt)));
      }
    }
  }, [meta.riverId, store.version]); // eslint-disable-line react-hooks/exhaustive-deps

  // Invited by email, then joined: fold the leftover email-only entry into the real one (v0.58.2).
  useEffect(() => {
    const ps = profileStore();
    for (const x of store.list<{ id: string; profileId?: string; email?: string }>('person')) {
      if (!x.profileId) continue;
      const email = x.email || ps.get<{ email?: string }>('profile', x.profileId)?.email;
      mergeInvitedPlaceholders(store, x.id, email);
    }
  }, [store.version]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    riverStore.seed([
      ...river.rapids.map((r) => ({ kind: 'rapid', id: r.id, data: r })),
      ...river.campsites.map((c) => ({ kind: 'campsite', id: c.id, data: c })),
      ...river.pois.map((p) => ({ kind: 'poi', id: p.id, data: p })),
    ]);
  }, [river, riverStore]);

  // The photo on someone's profile wins everywhere (v0.71): an uploaded picture replaces the Google one,
  // even on trips whose copy of the person still has the old photo.
  // Observers follow along but aren't on the crew (v0.79); people who left are shown as declined.
  const people = store.list<Person>('person').filter((p) => !(p as { observer?: boolean }).observer).sort((a, b) => a.name.localeCompare(b.name)).map((p) => {
    const pid = (p as { profileId?: string }).profileId;
    const prof = pid ? profileStore().get<{ photo?: string }>('profile', pid)?.photo : undefined;
    return prof && prof !== (p as { photo?: string }).photo ? { ...p, photo: prof } : p;
  });
  for (const pr of profileStore().list<{ name?: string; photo?: string }>('profile')) registerPhoto(pr.name, pr.photo);
  // Make every crew member's photo available to avatars by name.
  for (const p of people as (Person & { photo?: string })[]) registerPhoto(p.name, p.photo);
  const me = store.me;
  const value = useMemo<Ctx>(
    () => ({
      tripId, store, riverStore, meta, river, route, people, me,
      setMe: (id: string) => {
        store.me = id;
        riverStore.me = id;
        localStorage.setItem('srtp:me:' + tripId, id);
        store.emit();
      },
      // Someone off the crew (an observer, v0.79) still has a name: their record is kept (v0.81.3).
      nameOf: (id?: string) => people.find((p) => p.id === id)?.name || (id ? store.get<{ name?: string }>('person', id)?.name || 'Unknown' : ''),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.version, riverStore.version, me],
  );
  riverStore.me = me;
  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

/** "River Details" on river trips, "Route Details" on flat water trips (v0.16, review note 6). */
export const detailsLabel = (meta: { paddling?: string } | any, river?: { paddling?: string[] }) =>
  meta?.paddling === 'Flat Water' || (river?.paddling && !river.paddling.includes('whitewater')) ? 'Route Details' : 'River Details';

/** A flatwater trip (v0.110). Trips that never answered count as whitewater. */
export const isFlat = (meta?: { paddling?: string }) => meta?.paddling === 'Flat Water';
