/**
 * The app's default content (v0.104): the gear lists, starter to do tasks, post-trip tasks and pantry
 * items every new trip starts with. They're written into the code ("baked in"); the app owner can
 * change them without a new version. Changes live in the shared store "defaults" as one "seed" record
 * per changed item: a new wording, a removal, or an item added to a list. Each new trip starts from
 * the baked list with those changes applied. The server only accepts changes to this store from the
 * owner's Google account.
 *
 * The owner is not shown as anything special in the app. They just see, when they change or remove a
 * default item on a trip, a choice: this trip only, or the app's default too.
 */
import { useSyncExternalStore } from 'react';
import { account } from './auth';
import { authOn, getStore } from './store';

const OWNER = 'timothyjrobinson@gmail.com';

/** True for the app owner (by Google account). Without accounts (demo), a private switch on this device. */
export function isOwner() {
  if (authOn) return (account()?.email || '').toLowerCase() === OWNER;
  try { return localStorage.getItem('srtp:owner') === '1'; } catch { return false; }
}

export type SeedList = 'gear' | 'task' | 'post' | 'pantry';
export type Seed = {
  list: SeedList;
  /** The item's baked-in wording, lower case; or "+<id>" for an item the owner added. */
  key: string;
  removed?: boolean;
  /** New wording (or the wording of an added item). */
  text?: string;
  notes?: string;
  category?: string;
  group?: 'communal' | 'personal';
  order?: number;
};

export const defaultsStore = () => getStore('defaults');
/** Re-render when the defaults change. */
export function useDefaults() {
  const s = defaultsStore();
  useSyncExternalStore(s.subscribe, () => s.version);
  return s;
}

const norm = (t: string) => t.trim().toLowerCase();
const seeds = (list: SeedList) => defaultsStore().list<Seed>('seed').filter((s) => s.list === list);

/** A baked list of wordings with the owner's changes applied (renamed, removed, added). */
export function effectiveTexts(list: SeedList, baked: string[]): string[] {
  const by = new Map(seeds(list).map((s) => [s.key, s]));
  const out = baked.filter((t) => !by.get(norm(t))?.removed).map((t) => by.get(norm(t))?.text || t);
  for (const s of seeds(list)) if (s.key.startsWith('+') && !s.removed && s.text) out.push(s.text);
  return out;
}

type GearLike = { name: string; group: 'communal' | 'personal'; category: string; notes?: string; qty?: number };
/** The baked gear items with the owner's changes applied. */
export function effectiveGear<T extends GearLike>(baked: T[]): T[] {
  const by = new Map(seeds('gear').map((s) => [s.key, s]));
  const out: T[] = [];
  for (const g of baked) {
    const s = by.get(norm(g.name));
    if (s?.removed) continue;
    out.push(s ? { ...g, name: s.text || g.name, notes: s.notes ?? g.notes, category: s.category || g.category } : g);
  }
  for (const s of seeds('gear')) if (s.key.startsWith('+') && !s.removed && s.text) out.push({ name: s.text, group: s.group || 'communal', category: s.category || 'Camp Gear', notes: s.notes } as T);
  return out;
}

/**
 * Which default item a trip's item came from: its seed key, or null when it's the crew's own.
 * Matches on the current default wording, so an item renamed only on this trip no longer counts.
 */
export function bakedKey(list: SeedList, baked: string[], text: string): string | null {
  const t = norm(text);
  const by = seeds(list);
  for (const b of baked) {
    const s = by.find((x) => x.key === norm(b));
    if (s?.removed) continue;
    if (norm(s?.text || b) === t) return norm(b);
  }
  const added = by.find((s) => s.key.startsWith('+') && !s.removed && s.text && norm(s.text) === t);
  return added ? added.key : null;
}

/** Change a default item (rename, notes, section) or remove it from the defaults. */
export function setDefault(list: SeedList, key: string, patch: Partial<Seed>) {
  const id = `${list}:${key}`;
  const cur = defaultsStore().get<Seed>('seed', id);
  defaultsStore().put('seed', id, { ...cur, list, key, ...patch });
}

/** Add an item to a default list. */
export function addDefault(list: SeedList, item: Omit<Seed, 'list' | 'key'>) {
  const key = '+' + Math.random().toString(36).slice(2, 10);
  defaultsStore().put('seed', `${list}:${key}`, { list, key, ...item });
}
