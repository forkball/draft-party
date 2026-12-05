/**
 * The decades a room can draft from, as their first year: 1980 is the 1980s. An artist is in
 * every decade one of their top tracks first came out in (their `years`, see `years.ts`).
 *
 * `@draft/api` builds the room setting from it, through the `@draft/catalog/decades` export,
 * so this file runs in the browser too: no imports.
 */
export const DECADES = [1960, 1970, 1980, 1990, 2000, 2010, 2020] as const;

export type Decade = (typeof DECADES)[number];

/** Whether any of an artist's years falls in the decade. */
export function isInDecade(years: readonly number[] | undefined, decade: number): boolean {
  return (years ?? []).some((year) => year - (year % 10) === decade);
}
