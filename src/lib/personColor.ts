/**
 * A colour for each person on the trip (v0.205.3), for name pills: everyone gets a different one, in
 * crew order, from the same twelve-colour category palette the to-do labels use. Each pair (text on a
 * pale fill) passes 4.5:1. In dark mode the CSS darkens the fill and lightens the text.
 */
import { useTripCtx } from './trip';
import type { CSSProperties } from 'react';

const PALETTE: [string, string][] = [
  ['#c4116e', '#fde8f3'], ['#1d4ed8', '#e8efff'], ['#047857', '#e3f6ee'], ['#b45309', '#fff3e0'],
  ['#0f766e', '#e0f5f2'], ['#6d28d9', '#f1eafe'], ['#0369a1', '#e3f2fb'], ['#be123c', '#fde8ec'],
  ['#4d7c0f', '#eef6e0'], ['#a21caf', '#fbe9fd'], ['#c2410c', '#fff0e6'], ['#475569', '#eef1f5'],
];

/** Returns the style for a person's pill (CSS variables --pc-fg and --pc-bg). */
export function usePersonColor() {
  const { people } = useTripCtx();
  return (id: string): CSSProperties => {
    const i = Math.max(0, people.findIndex((p) => p.id === id));
    const [fg, bg] = PALETTE[i % PALETTE.length];
    return { ['--pc-fg' as string]: fg, ['--pc-bg' as string]: bg } as CSSProperties;
  };
}
