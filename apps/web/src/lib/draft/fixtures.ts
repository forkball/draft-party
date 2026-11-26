// Draft fixtures built with the real rules: a 3-player draft played to each state
// the draft screen has to show, and a full room's first lot. Component tests use them, and so does the
// fixtures page that development and preview builds serve (`/dev/draft`).
import type { DraftArtists, DraftView } from "@draft/api";
import {
  apply,
  MAX_PLAYERS,
  POOL_DEPTH_PER_PLAYER,
  splitTiers,
  startDraft,
  TIER_COUNT,
  type Action,
  type DraftState,
  type GameEvent,
  type PlayerId,
  type PoolArtist,
} from "@draft/game";

export const FIXTURE_CODE = "K7MPQ2";
export const FIXTURE_T0 = Date.UTC(2026, 10, 18, 20, 0, 0);
export const OPEN_MS = 15_000;
export const BID_MS = 10_000;

export const ANA = "p1";
export const BEN = "p2";
export const CAL = "p3";

// Made-up acts. 3 players need 2 × 3 per tier, so 30 fill the 5 tiers.
const NAMES = [
  "The Velvet Static",
  "Neon Harbor",
  "Moth & Lantern",
  "Glass Cathedral",
  "Saint Juniper",
  "Paper Comets",
  "Low Orbit Choir",
  "Wildfire Radio",
  "The Quiet Engines",
  "Marigold Riot",
  "Echo Valley Kings",
  "Copper Tides",
  "Night Bus Theory",
  "Hollow Pines",
  "Sundial",
  "The Lemon Crowns",
  "Static Bloom",
  "Fern & Fable",
  "Midnight Arcade",
  "Tidepool",
  "Kite Season",
  "Brass Animals",
  "The Slow Parade",
  "Velour",
  "Ghost Orchard",
  "Little Thunder",
  "Plum Tree Social",
  "The Weekend Myth",
  "Satellite Hearts",
  "Arrowhead",
];

export const POOL: PoolArtist[] = NAMES.map((name, i) => ({
  id: name.toLowerCase().replace(/[^a-z]+/g, "-"),
  name,
  popularity: 100 - i,
}));

/** Every artist in `pool` with their tier, as the server sends them in a snapshot. */
export function artistsOf(pool: readonly PoolArtist[]): DraftArtists {
  return Object.fromEntries(
    splitTiers(pool).flatMap((ids, i) =>
      ids.map((id) => [id, { name: pool.find((artist) => artist.id === id)!.name, tier: i + 1 }]),
    ),
  );
}

export const ARTISTS: DraftArtists = artistsOf(POOL);

/** A full room needs more artists: the made-up acts again, then their second albums. */
const FULL_ROOM_POOL: PoolArtist[] = Array.from(
  { length: TIER_COUNT * POOL_DEPTH_PER_PLAYER * MAX_PLAYERS },
  (_, i) => {
    const name =
      i < NAMES.length
        ? NAMES[i]!
        : `${NAMES[i % NAMES.length]!} ${Math.floor(i / NAMES.length) + 1}`;
    return { id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, popularity: 1000 - i };
  },
);

/** A draft at a moment in time: the full state, and the server's clock then. */
export interface Moment {
  state: DraftState;
  now: number;
  /** The last action's events, as a `draft:update` would carry them. */
  events: GameEvent[];
  /** The state before that action. */
  before: DraftState;
}

/** What the room server sends `viewerId`: the state without the pool, the generator or the artists. */
export function viewOf(state: DraftState, viewerId: PlayerId, code = FIXTURE_CODE): DraftView {
  const { pool, rngState: _rng, artists: _artists, lot, ...rest } = state;
  let lotView: DraftView["lot"] = null;
  if (lot) {
    const { offerField, ...shared } = lot;
    lotView = lot.openerId === viewerId ? { ...shared, offerField } : shared;
  }
  return { ...rest, code, lot: lotView, artistsLeftByTier: pool.map((ids) => ids.length) };
}

export const PLAYERS = [
  { id: ANA, name: "Ana" },
  { id: BEN, name: "Ben" },
  { id: CAL, name: "Cal" },
];

/** Ana, Ben and Cal, then enough more for a full room. Two names are as long as they can be. */
const FULL_ROOM_PLAYERS = [
  ...PLAYERS,
  ...["Dee", "Christabelle", "Eli", "Maximilian99", "Fay", "Gus", "Hal", "Ivy", "Jo"]
    .slice(0, MAX_PLAYERS - PLAYERS.length)
    .map((name, i) => ({ id: `p${i + PLAYERS.length + 1}`, name })),
];

export function start(t0 = FIXTURE_T0, order = [ANA, BEN, CAL]): Moment {
  const result = startDraft({
    players: PLAYERS,
    pool: POOL,
    settings: { budget: 30, openTimeoutMs: OPEN_MS, bidTimeoutMs: BID_MS },
    seed: 7,
    now: t0,
    order,
  });
  if (!result.ok) throw new Error(`The fixture draft didn't start: ${result.reason}`);
  return { state: result.state, now: t0, events: result.events, before: result.state };
}

/** Applies an action at `at`, which must succeed. */
export function act(moment: Moment, action: Action, at = moment.now): Moment {
  const result = apply(moment.state, action, at);
  if (!result.ok) throw new Error(`The fixture's ${action.type} failed: ${result.reason}`);
  return { state: result.state, now: at, events: result.events, before: moment.state };
}

const open = (playerId: PlayerId, amount: number): Action => ({ type: "open", playerId, amount });
const bid = (playerId: PlayerId, amount: number): Action => ({ type: "bid", playerId, amount });
const tick: Action = { type: "tick" };

/** Plays the current lot so `winner` gets it for `price`, then waits out the break. */
function playLot(moment: Moment, winner: PlayerId, price: number): Moment {
  const opener = moment.state.lot!.openerId;
  if (winner === opener) {
    moment = act(moment, open(opener, price), moment.now + 1000);
  } else {
    moment = act(moment, open(opener, 0), moment.now + 1000);
    moment = act(moment, bid(winner, price), moment.now + 1000);
  }
  // A lot nobody can outbid is already awarded.
  if (moment.state.lot) moment = act(moment, tick, moment.state.lot.deadline);
  if (moment.state.nextLotAt !== null) moment = act(moment, tick, moment.state.nextLotAt);
  return moment;
}

// The scenarios. Each takes the time the draft started, so the fixtures page can
// start them now and watch their countdowns run.

/** Lot 1: Ana is the opener, and hasn't opened yet. */
export const opening = (t0 = FIXTURE_T0): Moment => ({ ...start(t0), now: t0 + 3000 });

/** Ana opened at $3, so she holds the high bid. */
export const holding = (t0 = FIXTURE_T0): Moment => act(opening(t0), open(ANA, 3), t0 + 4000);

/** Ben bid $6 over Ana's opening offer, so Ana was outbid. */
export const outbid = (t0 = FIXTURE_T0): Moment => act(holding(t0), bid(BEN, 6), t0 + 6000);

/** Ana opened at $3, and Ben passed on it. Cal can still bid. */
export const passedOn = (t0 = FIXTURE_T0): Moment =>
  act(holding(t0), { type: "pass", playerId: BEN }, t0 + 5000);

/** Ana opened at $3, and Ben folded: he's out of this lot. */
export const foldedOn = (t0 = FIXTURE_T0): Moment =>
  act(holding(t0), { type: "fold", playerId: BEN }, t0 + 5000);

/** Ana skipped lot 1, so Ben opens it instead. */
export const skipped = (t0 = FIXTURE_T0): Moment =>
  act(opening(t0), { type: "skip", playerId: ANA }, t0 + 4000);

/** Ana and Ben skipped lot 1, so Cal is the last who could open: it's hers to claim. */
export const lastOpener = (t0 = FIXTURE_T0): Moment =>
  act(skipped(t0), { type: "skip", playerId: BEN }, t0 + 5000);

/** Lot 1, with Ana's skips used up in earlier lots: she has to open. */
export function outOfSkips(t0 = FIXTURE_T0): Moment {
  const moment = opening(t0);
  const players = {
    ...moment.state.players,
    [ANA]: { ...moment.state.players[ANA]!, skipsLeft: 0 },
  };
  return { ...moment, state: { ...moment.state, players } };
}

/** Lot 1 went to Ben for $6, and it's the break before lot 2. */
export function lotBreak(t0 = FIXTURE_T0): Moment {
  const moment = outbid(t0);
  return act(moment, tick, moment.state.lot!.deadline + 1000);
}

/** Ana spent all $30 on lot 1, and Ben opened lot 2 at $2. */
export function broke(t0 = FIXTURE_T0): Moment {
  const moment = playLot(start(t0), ANA, 30);
  return act(moment, open(BEN, 2), moment.now + 2000);
}

/** Ana won 5 headliners for $1 each, so her lineup is full. Then the next lot opened at $2. */
export function fullLineup(t0 = FIXTURE_T0): Moment {
  let moment = start(t0);
  for (let i = 0; i < 5; i++) moment = playLot(moment, ANA, 1);
  return act(moment, open(moment.state.lot!.openerId, 2), moment.now + 2000);
}

/** Ben and Cal have full lineups, so Ana is the only one who could bid on her lot. */
export function alone(t0 = FIXTURE_T0): Moment {
  const moment = opening(t0);
  const full = Array.from({ length: 5 }, (_, i) => ({ artistId: `won-${i}`, tier: 1, price: 1 }));
  const players = { ...moment.state.players };
  for (const id of [BEN, CAL]) players[id] = { ...players[id]!, lineup: full };
  return { ...moment, state: { ...moment.state, players } };
}

/** Every lineup is full: each player won the lots they opened. */
export function complete(t0 = FIXTURE_T0): Moment {
  let moment = start(t0);
  for (let i = 0; moment.state.phase !== "complete"; i++) {
    moment = playLot(moment, moment.state.lot!.openerId, (i % 4) + 1);
  }
  return moment;
}

/** Lot 1 of a full room: Ana is the opener, and hasn't opened yet. */
export function fullRoom(t0 = FIXTURE_T0): Moment {
  const result = startDraft({
    players: FULL_ROOM_PLAYERS,
    pool: FULL_ROOM_POOL,
    settings: { budget: 30, openTimeoutMs: OPEN_MS, bidTimeoutMs: BID_MS },
    seed: 7,
    now: t0,
    order: FULL_ROOM_PLAYERS.map((player) => player.id),
  });
  if (!result.ok) throw new Error(`The full room didn't start: ${result.reason}`);
  return { state: result.state, now: t0 + 3000, events: result.events, before: result.state };
}

/** Lot 1 of a full room: Ana opened at $3, and everyone else can bid. */
export const fullRoomBidding = (t0 = FIXTURE_T0): Moment =>
  act(fullRoom(t0), open(ANA, 3), t0 + 4000);

/** Each state the draft screen has to show, and whose screen to show it on. */
export const SCENARIOS = {
  "Opener during opening": { build: opening, viewer: ANA },
  "Waiting for the opener": { build: opening, viewer: BEN },
  "Opener after a skip": { build: skipped, viewer: BEN },
  "Last opener after skips": { build: lastOpener, viewer: CAL },
  "Out of skips": { build: outOfSkips, viewer: ANA },
  "Holding the high bid": { build: holding, viewer: ANA },
  Bidding: { build: holding, viewer: CAL },
  Outbid: { build: outbid, viewer: ANA },
  Passed: { build: passedOn, viewer: BEN },
  Folded: { build: foldedOn, viewer: BEN },
  "Break between lots": { build: lotBreak, viewer: ANA },
  Broke: { build: broke, viewer: ANA },
  "Full lineup": { build: fullLineup, viewer: ANA },
  "Only player left": { build: alone, viewer: ANA },
  "Draft complete": { build: complete, viewer: ANA },
  "Full room": { build: fullRoom, viewer: BEN },
  "Full room, bidding": { build: fullRoomBidding, viewer: BEN },
} satisfies Record<string, { build: (t0?: number) => Moment; viewer: PlayerId }>;

export type ScenarioName = keyof typeof SCENARIOS;
