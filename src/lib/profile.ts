import { OWNED_GEAR } from '../data/profile';
import { MY_GEAR } from '../data/myGear';
import { CRAFTS, DIET_ALLERGY, DIET_RELIGIOUS, EXPERT, NO_EXPERIENCE, hasBackcountry, shortSkill, type Craft } from '../data/profileQuestions';
import { getStore, knownTrips, setProfileKeysProvider, uid, type TripStore } from './store';

type YN = 'yes' | 'no' | '';
/** One training certificate: when it expires, or that it doesn't. */
export type CertEntry = { expires?: string; noExpiry?: boolean };
export type FleetBoat = {
  id: string;
  /** Tandem canoe / Solo canoe / Kayak (older entries used "type"). */
  kind?: string;
  type?: string;
  catalogId?: string;
  maker?: string;
  model?: string;
  material?: string;
  name?: string;
  colour?: string;
  colourOther?: string;
  outfitted?: 'yes' | 'no' | 'unsure';
  planOutfit?: YN;
  outfitFor?: ('tandem' | 'solo')[];
  /** Outfitting for either way of paddling: grab handles, flotation cages, skid plates (v0.155). */
  outfitGeneral?: string[];
  outfitTandem?: string[];
  outfitSolo?: string[];
  dedFloatBags?: YN;
  dedThighStraps?: YN;
  dedPainters?: YN;
  dedBailer?: YN;
  sprayDeck?: YN;
  /** The owner's answer when the catalogue doesn't say (or the boat isn't listed). */
  water?: 'whitewater' | 'flatwater';
  condition?: string;
  /** Everyone who owns this boat, the owner included, when it is co-owned (v0.77). */
  owners?: { pid: string; name: string }[];
  /** When this copy last came from the shared record. */
  sharedAt?: string;
  /** A club boat (v0.79): 'SRO' puts it in every SRO member's fleet and names it "SRO's …" on trips. */
  club?: string;
  /** Willing to lend this boat to other paddlers on a trip (v0.131). Only these can be offered to borrow. */
  lend?: YN;
  /** Who it can be lent to (v0.167): Core SRO members, or members and guests. Set means lend = 'yes'. */
  lendTo?: 'core' | 'guests';
  /** Kept out of view when others browse this person's boats or gear library (v0.169). */
  hidden?: boolean;
  /** Pictures of the boat (v0.153), main first in `photo`, the rest in `morePhotos`. */
  photo?: string;
  morePhotos?: string[];
  /** Anything else about the boat (v0.153). */
  notes?: string;
};

export type Cert = { has: boolean; level?: string; expires?: string; notes?: string };
export type TripHistory = { tripId?: string; name: string; river?: string; dates?: string; notes?: string };
export type Child = { id: string; name: string; age?: string; water?: 'whitewater' | 'portage' | ''; pfd?: YN; helmet?: YN };
export type Dog = { id: string; name: string; breed?: string; age?: string; pfd?: YN; size?: 'Small' | 'Medium' | 'Large'; sex?: 'Male' | 'Female'; neutered?: boolean; water?: 'whitewater' | 'portage' | '' };

/** A vehicle in a profile (v0.16). Capacities are what it can carry, not counting the driver. */
export type Vehicle = { id: string; makeModel?: string; colour?: string; plate?: string; passengers?: number; roofBoats?: number; towing?: string; canTow?: YN };
/** A trailer in a profile (v0.16). Gear space gets a proper estimate later (115 L bag "spaces"). */
export type Trailer = { id: string; name?: string; boats?: number; gearSpace?: string; location?: string; lend?: boolean };

/** Email notification choices. Emails go only to an address confirmed with a code (see apps-script/Code.gs). */
export type NotifySettings = { email: 'off' | 'hourly' | 'daily'; events: 'involved' | 'all' };

/** A look saved for reuse (v0.202): a club's colours, logo, font and banner. */
export type SavedTheme = { id: string; name: string; theme: import('./trip').TripTheme };

export type Profile = {
  /** Looks this person has saved, and the one (by id) their new trips start with (v0.202). */
  themes?: SavedTheme[];
  newTripTheme?: string;
  /** My gear library (v0.137): the gear this person owns, by category, with optional photos. */
  gearLib?: { cats: string[]; items: { id: string; name: string; brand?: string; cat: string; desc?: string; photo?: string; added?: string }[]; sets?: { id: string; name: string; items: string[] }[]; subs?: Record<string, string[]> };
  /** Set when the gear library is kept in the person's own Google Drive instead (v0.146; lib/driveGear.ts). */
  gearLibDrive?: { fileId: string; folderId: string; since: string };
  /** When this person finished or skipped the first-time trip tour (v0.132), so it shows once per account. */
  tourSeen?: string;
  name: string;
  notify?: NotifySettings;
  /** Distances and speeds in kilometres (default) or miles and feet (v0.192). */
  units?: 'metric' | 'imperial';
  /** Small square JPEG (data URL), shown for this person around the app. */
  photo?: string;
  email?: string;
  phone?: string;
  /** Current address (replaced home town in v0.7). Shared only with trip members and connections. */
  address?: string;
  town?: string;
  /** Composed from the three emergency fields below; what trips show. */
  emergency?: string;
  emergencyName?: string;
  emergencyRelation?: string;
  emergencyPhone?: string;
  emergencyEmail?: string;
  /** Vehicles and trailers (v0.16). Drivers pick one for each trip. */
  vehicles?: Vehicle[];
  trailers?: Trailer[];
  /** Lending (v0.16): fleet boat ids you'd lend, and a note of gear you'd lend. Shown to paddling partners. */
  lendBoats?: string[];
  lendGear?: string;
  /** "Pin kit carried on person at all times" (v0.16): ticks the pin kit for their boat on the gear list. */
  pinKitOnPerson?: YN;
  /** Personal trip itineraries saved from "Save Pre-trip Itinerary" (v0.16), by trip id. */
  itineraries?: Record<string, { trip: string; text: string; at: string }>;
  /** When the person last pressed Save profile. */
  savedAt?: string;
  created?: string;
  diet?: string;
  medical?: string;
  level?: string;
  maxClassTandem?: string;
  maxClassSolo?: string;
  years?: string;
  skills?: Record<string, boolean>;
  certs?: Record<string, Cert>;
  otherCerts?: string;
  side?: string;
  positions?: Record<string, string>; // solo/stern/bow -> Prefer | Happy to | Rather not
  roles?: string[];
  /** Tripping interests (v0.102), from INTERESTS. */
  interests?: string[];
  /** What's in my repair kit (v0.105), one item per line. Optional. */
  repairKit?: string;
  otherRole?: string;
  prefs?: Record<string, string>;
  prefNotes?: string;
  gear?: Record<string, { has: boolean; spare?: boolean; detail?: string; kind?: string }>;
  /** Paddler Type Survey answers (v0.17). */
  survey?: import('../data/paddlerSurvey').SurveyAnswers;
  /** Tents I own (v0.17, note 96). */
  tents?: { id: string; name?: string; sleeps?: number }[];
  trips?: TripHistory[];
  updated?: string;

  // ---- Mandatory profile (v0.3) ----
  crafts?: Craft[];
  craftSkill?: Partial<Record<Craft, string>>;
  expertTraining?: string;
  tripExp?: Partial<Record<Craft, string>>;
  tandemExp?: string[];
  swim?: YN;
  swimTraining?: YN;
  swimCerts?: Record<string, CertEntry>;
  canoeTraining?: YN;
  canoeCerts?: Record<string, CertEntry>;
  rescueTraining?: YN;
  rescueCerts?: Record<string, CertEntry>;
  firstAidTraining?: YN;
  firstAidCerts?: Record<string, CertEntry>;
  medCond?: YN;
  medCondText?: string;
  meds?: YN;
  medsPeer?: YN;
  epi?: YN;
  epiAllergy?: string;
  dietIssues?: YN;
  diets?: string[];
  /** "I need my own tent" (v0.11): puts them in their own tent on Tents. */
  ownTent?: boolean;
  dietAllergy?: string;
  dietReligious?: string;
  /** Set once the mandatory part is complete. */
  coreDone?: boolean;
  fleetStep?: 'skipped' | 'started';
  fleet?: FleetBoat[];
  /** My Gear (v0.5): whitewater gear, Yes/No per item (see data/myGear.ts). */
  myGear?: Record<string, YN>;
  /** Profile ids of people you're connected with (v0.6). Used to add them to trips you plan. */
  connections?: string[];
  /** Connections you've marked as paddling partners by hand (v0.15). People you've tripped with are partners too. */
  partners?: string[];
  /** Children and dogs you bring on trips (v0.8), kept so they can be picked again on future trips. */
  kids?: Child[];
  dogs?: Dog[];
  rescuePfd?: YN;
};

// ---------------------------------------------------------------- mandatory profile helpers

export const skillFor = (p: Profile, c: Craft) => (p.crafts?.includes(c) ? p.craftSkill?.[c] : undefined) || NO_EXPERIENCE;
export const isExpert = (p: Profile) => (p.crafts || []).some((c) => p.craftSkill?.[c] === EXPERT);

/** Everything still missing from the mandatory part, in question order. Empty = complete. */
export const emergencyText = (p: Profile) =>
  p.emergencyName?.trim() ? [p.emergencyName.trim(), p.emergencyRelation?.trim() && `(${p.emergencyRelation.trim()})`, p.emergencyPhone?.trim()].filter(Boolean).join(' ') : p.emergency || '';

export function missingCore(p: Profile): string[] {
  const m: string[] = [];
  const certsOk = (yn: YN | undefined, certs: Record<string, CertEntry> | undefined, label: string) => {
    if (!yn) return m.push(label);
    if (yn !== 'yes') return;
    const list = Object.entries(certs || {});
    if (!list.length) m.push(`${label}: pick your training`);
    else if (list.some(([, e]) => !e.expires && !e.noExpiry)) m.push(`${label}: expiry dates`);
  };
  if (!p.name?.trim()) m.push('Full name');
  if (!p.email?.trim()) m.push('Email address');
  if (!p.phone?.trim()) m.push('Phone number');
  if (!p.address?.trim()) m.push('Home address');
  if (!p.emergencyName?.trim()) m.push('Emergency contact name');
  if (!p.emergencyPhone?.trim()) m.push('Emergency contact phone');
  const crafts = p.crafts || [];
  if (!crafts.length) m.push('What do you paddle?');
  for (const c of crafts) {
    if (!p.craftSkill?.[c]) m.push(`${c} paddling skill`);
    if (!p.tripExp?.[c]) m.push(`${c} trip experience`);
  }
  if (isExpert(p) && !p.expertTraining?.trim()) m.push('Details of your formal training (Expert)');
  if (crafts.includes('Canoe') && hasBackcountry(p.tripExp?.Canoe) && !p.tandemExp?.length) m.push('Trip experience in a tandem canoe');
  if ((crafts.includes('Canoe') || crafts.includes('Solo Canoe')) && !p.side) m.push('Which side you paddle on');
  if (!p.swim) m.push('Do you know how to swim?');
  if (p.swim === 'yes') certsOk(p.swimTraining, p.swimCerts, 'Swimming training');
  certsOk(p.canoeTraining, p.canoeCerts, 'Canoe or trip training');
  certsOk(p.rescueTraining, p.rescueCerts, 'Rescue training');
  certsOk(p.firstAidTraining, p.firstAidCerts, 'First aid training');
  if (!p.medCond) m.push('Medical conditions');
  else if (p.medCond === 'yes' && !p.medCondText?.trim()) m.push('Describe your medical condition');
  if (!p.meds) m.push('Daily medications');
  else if (p.meds === 'yes' && !p.medsPeer) m.push('Medication reminders from fellow paddlers');
  if (!p.epi) m.push('Epi-pen allergies');
  else if (p.epi === 'yes' && !p.epiAllergy?.trim()) m.push('Which allergy needs the epi-pen');
  if (!p.dietIssues) m.push('Dietary issues');
  else if (p.dietIssues === 'yes') {
    if (!p.diets?.length) m.push('Pick your dietary needs');
    if (p.diets?.includes(DIET_ALLERGY) && !p.dietAllergy?.trim()) m.push('Food allergy details');
    if (p.diets?.includes(DIET_RELIGIOUS) && !p.dietReligious?.trim()) m.push('Religious restriction details');
  }
  return m;
}

/** "Bronze Cross - Expired 2024", "Bronze Cross - expires Mar 2027", "Bronze Cross - no expiry". */
export function certLabel(name: string, e: CertEntry, today = new Date().toISOString().slice(0, 10)) {
  if (e.noExpiry) return `${name} - no expiry`;
  if (!e.expires) return `${name} - expiry not given`;
  const d = new Date(e.expires + 'T12:00');
  if (e.expires < today) return `${name} - Expired ${d.getFullYear()}`;
  return `${name} - expires ${d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`;
}
export const isExpired = (e: CertEntry) => !e.noExpiry && !!e.expires && e.expires < new Date().toISOString().slice(0, 10);

/** All training as display labels, grouped. */
export function trainingList(p: Profile) {
  const g = (yn: YN | undefined, certs?: Record<string, CertEntry>) => (yn === 'yes' ? Object.entries(certs || {}).map(([n, e]) => ({ label: certLabel(n, e), expired: isExpired(e) })) : []);
  return [
    { group: 'Swimming', items: p.swim === 'yes' ? g(p.swimTraining, p.swimCerts) : [] },
    { group: 'Canoe and trip', items: g(p.canoeTraining, p.canoeCerts) },
    { group: 'Rescue', items: g(p.rescueTraining, p.rescueCerts) },
    { group: 'First aid', items: g(p.firstAidTraining, p.firstAidCerts) },
  ];
}
/** Holds a current (or any) certificate whose name matches. */
export const holds = (p: Profile | undefined, re: RegExp) => !!p && trainingList(p).some((g) => g.items.some((i) => re.test(i.label)));

/** Short skills summary, e.g. "Canoe: Intermediate - White Water · Solo Canoe: Novice/Beginner". */
export function skillSummary(p: Profile) {
  const crafts = p.crafts || [];
  if (!crafts.length) return p.level || '';
  return crafts.map((c) => `${c}: ${shortSkill(p.craftSkill?.[c])}`).join(' · ');
}
export function dietSummary(p: Profile) {
  if (p.dietIssues !== 'yes') return p.diet || '';
  return (p.diets || []).map((d) => (d === DIET_ALLERGY && p.dietAllergy ? `Food allergy/sensitivity: ${p.dietAllergy}` : d === DIET_RELIGIOUS && p.dietReligious ? `Religious restrictions: ${p.dietReligious}` : d.startsWith('My diet is complicated') ? 'Makes all their own food' : d)).join('; ');
}
/** Tandem bow/stern preference from experience (used for boat seating). */
export function positionPrefs(p: Profile): Record<string, string> {
  if (p.positions && Object.keys(p.positions).length) return p.positions;
  const t = p.tandemExp || [];
  if (t.includes('Bow and stern experience') || (t.includes('Bow only') && t.includes('Stern only'))) return {};
  if (t.includes('Bow only')) return { bow: 'Prefer', stern: 'Rather not' };
  if (t.includes('Stern only')) return { stern: 'Prefer', bow: 'Rather not' };
  return {};
}
export { CRAFTS };

setProfileKeysProvider(() => ownedProfileKeys());

/** Profiles this device knows about (shared mode: fetched one by one, never as a set) or this browser's (demo mode). */
export const profileStore = () => getStore('profiles');
export const myProfileId = () => localStorage.getItem('srtp:myProfile') || '';
/**
 * The profile behind a trip person: their linked profile, or this device's profile when the person
 * hasn't been linked yet but has the same first name (v0.17, notes 101 and 103).
 */
export function profileIdFor(person?: { profileId?: string; name?: string }) {
  if (person?.profileId) return person.profileId;
  const mine = myProfileId();
  if (!mine || !person?.name) return undefined;
  const prof = profileStore().get<Profile>('profile', mine);
  const first = (n?: string) => (n || '').trim().split(/\s+/)[0].toLowerCase();
  return prof && first(prof.name) && first(prof.name) === first(person.name) ? mine : undefined;
}
export const setMyProfileId = (id: string) => {
  localStorage.setItem('srtp:myProfile', id);
  if (!profileKey(id)) setProfileKey(id, newKey());
};

// ---------- Profile edit keys ----------
// Each profile has a private key that only its owner's devices hold. The shared Sheet lets a
// profile be changed (and its invitations be read) only with that key. Share links never carry it,
// except the "my other devices" link.
const keyName = (id: string) => 'srtp:pkey:' + id;
const newKey = () => (uid() + uid()).replace(/-/g, '');
export const profileKey = (id: string) => localStorage.getItem(keyName(id)) || '';
export const setProfileKey = (id: string, key: string) => {
  if (/^[A-Za-z0-9]{20,200}$/.test(key)) localStorage.setItem(keyName(id), key);
};
/** Every profile this device owns, with its key. */
export function ownedProfileKeys(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) || '';
    if (k.startsWith('srtp:pkey:')) out[k.slice(10)] = localStorage.getItem(k) || '';
  }
  const mine = myProfileId();
  if (mine && !out[mine]) {
    const key = newKey();
    setProfileKey(mine, key);
    out[mine] = key;
  }
  return out;
}

/** A profile made on this device belongs to it: the new id comes with its key. */
export function newProfileId() {
  const id = uid().replace(/-/g, '').slice(0, 16);
  setProfileKey(id, newKey());
  return id;
}

/** A self-contained profile code, so a profile can be shared even without the shared database. */
export function encodeProfile(id: string, p: Profile) {
  const json = JSON.stringify({ v: 1, id, p });
  return 'SRP1.' + btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeProfile(text: string): { id: string; p: Profile; key?: string } | null {
  const t = text.trim();
  const key = t.match(/[?&]k=([A-Za-z0-9]{20,200})/)?.[1];
  const code = t.match(/SRP1\.([A-Za-z0-9_-]+)/);
  if (code) {
    try {
      const b64 = code[1].replace(/-/g, '+').replace(/_/g, '/');
      const obj = JSON.parse(decodeURIComponent(escape(atob(b64))));
      if (obj?.p?.name) return { id: obj.id || newProfileId(), p: obj.p, key };
    } catch {
      return null;
    }
  }
  const link = t.match(/profile\/([A-Za-z0-9]+)/);
  if (link) {
    const p = profileStore().get<Profile>('profile', link[1]);
    if (p) return { id: link[1], p, key };
  }
  return null;
}

export function profileLink(id: string, p: Profile) {
  return `${location.origin}${location.pathname}#/profile/${id}?c=${encodeProfile(id, p)}`;
}

/** Your own link for your other devices: includes the edit key, so keep it to yourself. */
export function deviceLink(id: string, p: Profile) {
  return `${profileLink(id, p)}&k=${profileKey(id)}&mine=1`;
}

export function summary(p: Profile) {
  const bits: string[] = [];
  const sk = skillSummary(p);
  if (sk) bits.push(sk);
  if (p.side) bits.push(`paddles ${p.side.toLowerCase()}`);
  return bits.join(', ');
}

/**
 * Adds (or refreshes) a person in a trip from their profile: contact details, skills summary,
 * and "Have it" ticks on the trip gear list for gear they own. Also records the trip in their history.
 */
/**
 * Invited by email, then joined (v0.58.2): the email-only "invited" entry and the person's real entry
 * are one person. Folds the email-only entries into `personId` and marks their invitation joined.
 */
export function mergeInvitedPlaceholders(store: TripStore, personId: string, email?: string) {
  const e = (email || '').trim().toLowerCase();
  if (!e) return;
  for (const x of store.list<any>('person')) {
    if (x.id === personId || x.profileId || (x.email || '').trim().toLowerCase() !== e) continue;
    const inv = store.get<any>('invite', x.id);
    if (inv) {
      if (!store.get('invite', personId)) store.put('invite', personId, { ...inv, personId, status: 'joined', joinedAt: new Date().toISOString() });
      store.remove('invite', x.id);
    }
    store.remove('person', x.id);
  }
}

export function importProfileIntoTrip(store: TripStore, profileId: string, p: Profile, trip: { id: string; name: string; river: string; dates?: string }, opts: { invited?: boolean } = {}) {
  const email = (p.email || '').trim().toLowerCase();
  // Their own entry, or the email-only entry made when they were invited by email.
  const existing = store.list<any>('person').find((x) => x.profileId === profileId)
    || (email ? store.list<any>('person').find((x) => !x.profileId && (x.email || '').trim().toLowerCase() === email) : undefined);
  const personId = existing?.id || uid();
  store.put('person', personId, {
    ...(existing || {}),
    name: p.name,
    phone: p.phone || '',
    emergency: emergencyText(p) || existing?.emergency || '',
    emergencyName: p.emergencyName || '',
    emergencyRelation: p.emergencyRelation || '',
    emergencyPhone: p.emergencyPhone || '',
    emergencyEmail: p.emergencyEmail || '',
    vehicles: p.vehicles || [],
    trailers: p.trailers || [],
    pinKitOnPerson: p.pinKitOnPerson === 'yes',
    address: p.address || '',
    diet: dietSummary(p),
    // Medical details live on the trip only: shared with this trip's crew for planning, not on the public profile.
    medical: p.medCond === 'yes' ? p.medCondText || '' : p.medical || '',
    epi: p.epi === 'yes' ? p.epiAllergy || 'allergy (details not given)' : '',
    medsReminder: p.meds === 'yes',
    medsPeer: p.meds === 'yes' && p.medsPeer === 'yes',
    skills: skillSummary(p),
    fleet: p.fleet || [],
    rescuePfd: p.myGear?.pfd === 'yes' && p.rescuePfd === 'yes',
    photo: p.photo || '',
    ownTent: !!p.ownTent,
    owner: p.name,
    // Invited by the planner: on the crew list but not confirmed until they join themselves.
    committed: opts.invited ? existing?.committed ?? false : existing?.invited ? true : existing?.committed ?? true,
    invited: !!opts.invited,
    profileId,
    ...(email ? { email } : {}),
  });
  mergeInvitedPlaceholders(store, personId, email);
  // Epi-pen: add one to the first aid gear for each paddler who needs it.
  const epiId = `epi-${personId}`;
  if (p.epi === 'yes') store.put('gear', epiId, { name: `Epi-Pen for ${p.name} (${p.epiAllergy || 'allergy'})`, group: 'communal', category: 'Emergency Gear', notes: 'First aid: keep with the first aid kit. Everyone should know where it is and how to use it.', why: `from a profile: ${p.name.split(' ')[0]}'s profile says they need an epi-pen`, order: -1, ...(store.get<{ removed?: boolean }>('gear', epiId)?.removed ? { removed: true } : {}) });
  else if (store.get('gear', epiId)) store.remove('gear', epiId);
  syncGearStatuses(store, personId, p);
  if (!opts.invited) {
    const inv = store.get<any>('invite', personId);
    if (inv && inv.status !== 'joined') store.patch('invite', personId, { status: 'joined', joinedAt: new Date().toISOString() });
  }
  // Trips you were only invited to go in your history once you join.
  if (opts.invited) return personId;
  // Trip history on the profile
  const ps = profileStore();
  const cur = ps.get<Profile>('profile', profileId) || p;
  const trips = cur.trips || [];
  if (!trips.some((t) => t.tripId === trip.id)) ps.put('profile', profileId, { ...cur, trips: [...trips, { tripId: trip.id, name: trip.name, river: trip.river, dates: trip.dates }] });
  return personId;
}

/** Push profile changes into every trip this person has joined, so trip plans stay current. */
export function syncProfileToTrips(profileId: string, p: Profile) {
  // The profile's own trip list, plus every trip this device knows (trips joined with a Google
  // account aren't always on the profile's list), v0.71.
  const seen = new Set<string>();
  const all = [...(p.trips || []), ...knownTrips().map((k) => ({ tripId: k.id, name: k.name, river: (k as { river?: string }).river || '', dates: (k as { dates?: string }).dates }))];
  for (const t of all) {
    if (!t.tripId || seen.has(t.tripId)) continue;
    seen.add(t.tripId);
    const store = getStore(t.tripId);
    if (store.list<any>('person').some((x) => x.profileId === profileId)) importProfileIntoTrip(store, profileId, p, { id: t.tripId, name: t.name, river: t.river || '', dates: t.dates });
  }
}

/**
 * Mark the trip gear list from the profile: My Gear "Yes" = Have it, "No" = Need to borrow,
 * plus the optional camping gear. Statuses set this way carry fromProfile, so they follow later profile
 * changes; anything the paddler sets by hand on the trip is left alone.
 */
function syncGearStatuses(store: TripStore, personId: string, p: Profile) {
  const gear = store.list<any>('gear');
  const findOrAdd = (t: { name: string; group: string; category: string }) => {
    const hit = gear.find((x) => x.name === t.name);
    if (hit) return hit.id as string;
    const id = store.add('gear', { ...t, order: gear.length, why: 'from a profile: On the whitewater gear list in the paddler profiles' });
    gear.push({ id, ...t });
    return id;
  };
  const apply = (gearId: string, status: 'have' | 'lend' | 'borrow' | null) => {
    const sid = `${gearId}:${personId}`;
    const cur = store.get<any>('gearStatus', sid);
    if (cur && !cur.fromProfile) return; // set by hand on the trip
    if (!status) { if (cur) store.remove('gearStatus', sid); return; }
    if (cur?.status !== status) store.put('gearStatus', sid, { ...(cur || {}), gearId, personId, status, fromProfile: true });
  };
  for (const g of MY_GEAR) {
    const a = p.myGear?.[g.id];
    const status = a === 'yes' ? 'have' : a === 'no' ? 'borrow' : null; // everyone should have each of these, pin kits and throw bags included
    if (!status) { const hit = gear.find((x) => x.name === g.trip.name); if (hit) apply(hit.id, null); continue; }
    apply(findOrAdd(g.trip), status);
  }
  const owned = new Map<string, 'have' | 'lend' | null>();
  for (const g of OWNED_GEAR) {
    const own = p.gear?.[g.id];
    const st = own?.has ? (own.spare ? 'lend' : 'have') : null;
    for (const name of g.match) if (owned.get(name) !== 'lend') owned.set(name, st || owned.get(name) || null);
  }
  for (const [name, st] of owned) {
    const item = gear.find((x) => x.name === name);
    if (item) apply(item.id, st);
  }
}

/** The items in someone's repair kit (v0.105), one per line, list marks removed. */
export const kitItems = (p?: { repairKit?: string }) => (p?.repairKit || '').split('\n').map((x) => x.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
