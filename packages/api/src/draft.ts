import type { DraftState, Lot } from "@draft/game";

/**
 * The current lot as players see it. `offerField` is the opener's draft offer:
 * it's only in the opener's own view, so nobody else sees the amount they're typing.
 */
export type LotView = Omit<Lot, "offerField"> & { offerField?: number };

/**
 * What clients see of a draft, built from the server's `DraftState` for one viewer.
 *
 * It keeps the state's field names, so the rules in `@draft/game` that only read
 * players and the lot work on it too. It leaves out three things:
 * - `rngState` and `pool`: with them, a client could replay the seeded generator
 *   and work out which artists come up next.
 * - `artists`: it's fixed for the whole draft and is most of the state's size,
 *   so it's sent once, as `DraftArtists`, when a client joins or the draft starts.
 */
export interface DraftView extends Omit<DraftState, "pool" | "rngState" | "artists" | "lot"> {
  /** The room's code. */
  code: string;
  /** `null` between lots, and once the draft is complete. */
  lot: LotView | null;
  /** How many artists are left in each tier, tier 1 first. Not which ones. */
  artistsLeftByTier: number[];
}

/** An artist in the draft's pool. */
export interface DraftArtist {
  name: string;
  /** 1 (headliner) to 5 (opener). */
  tier: number;
}

/** Every artist in a draft's pool, by ID: what lots and lineups refer to. */
export type DraftArtists = Record<string, DraftArtist>;

/**
 * Everything a client needs to show a draft from scratch: in the `room:join`
 * acknowledgement and in `draft:started`.
 */
export interface DraftSnapshot {
  /** The saved state's version: 1 when the draft starts, then one more per saved change. */
  version: number;
  view: DraftView;
  artists: DraftArtists;
  /** The server's clock when this was sent, in epoch ms, to correct the client's countdowns. */
  serverNow: number;
}
