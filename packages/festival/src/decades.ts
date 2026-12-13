/**
 * The decades a room can draft from, as their first year: 1980 is the 1980s. An artist is in
 * every decade one of their top tracks first came out in (their `years`, which `@draft/catalog`'s
 * `years.ts` finds).
 *
 * `@draft/api` builds the room setting from it, so this file runs in the browser too.
 */
export const DECADES = [1960, 1970, 1980, 1990, 2000, 2010, 2020] as const;

export type Decade = (typeof DECADES)[number];

/** The decade a year falls in, as its first year: 1987 → 1980. */
export const decadeOf = (year: number): number => year - (year % 10);

/** Every decade `years` fall in, earliest first, whether or not a room can draft from it. */
export function decadesOf(years: readonly number[]): number[] {
  return [...new Set(years.map(decadeOf))].sort((a, b) => a - b);
}

/** Whether any of an artist's years falls in the decade. */
export function isInDecade(years: readonly number[] | undefined, decade: number): boolean {
  return (years ?? []).some((year) => decadeOf(year) === decade);
}

/** A decade for people to read: "1980s". */
export const decadeLabel = (decade: number): string => `${decade}s`;
