import type { DraftArtists, DraftView, LotView } from "@draft/api";
import { splitTiers, type DraftState, type GameEvent, type Lot, type PlayerId } from "@draft/game";

/**
 * What `viewerId` may see of a draft. Every field is picked by hand rather than
 * copied with a spread, so a field added to `DraftState` stays private until
 * someone decides it's safe to send. It never includes `rngState` or `pool`:
 * with them, a client could work out which artists come up next.
 */
export function toDraftView(code: string, state: DraftState, viewerId: PlayerId): DraftView {
  return {
    code,
    phase: state.phase,
    settings: {
      openTimeoutMs: state.settings.openTimeoutMs,
      bidTimeoutMs: state.settings.bidTimeoutMs,
      lotBreakMs: state.settings.lotBreakMs,
    },
    players: Object.fromEntries(
      Object.entries(state.players).map(([id, { name, budget, lineup }]) => [
        id,
        {
          name,
          budget,
          lineup: lineup.map(({ artistId, tier, price }) => ({ artistId, tier, price })),
        },
      ]),
    ),
    order: [...state.order],
    openerIndex: state.openerIndex,
    discardsInARow: state.discardsInARow,
    lot: state.lot && toLotView(state.lot, viewerId),
    nextLotAt: state.nextLotAt,
    artistsLeftByTier: state.pool.map((tier) => tier.length),
  };
}

/** The opener's draft offer is theirs alone until they open. */
function toLotView(lot: Lot, viewerId: PlayerId): LotView {
  const { artistId, tier, openerId, phase, highBid, passed, folded, skipped, deadline } = lot;
  return {
    artistId,
    tier,
    openerId,
    phase,
    ...(highBid && { highBid: { playerId: highBid.playerId, amount: highBid.amount } }),
    passed: [...passed],
    folded: [...folded],
    skipped: [...skipped],
    deadline,
    ...(openerId === viewerId && { offerField: lot.offerField }),
  };
}

/** Every artist in the draft with their tier, as `splitTiers` assigned them when it started. */
export function toDraftArtists(state: DraftState): DraftArtists {
  const artists: DraftArtists = {};
  splitTiers(Object.values(state.artists)).forEach((ids, index) => {
    for (const id of ids) artists[id] = { name: state.artists[id]!.name, tier: index + 1 };
  });
  return artists;
}

/**
 * The events `viewerId` may see. `offerChanged` carries the opener's draft offer,
 * so like the offer field it's only theirs. Every other event is public.
 */
export function eventsFor(events: readonly GameEvent[], viewerId: PlayerId): GameEvent[] {
  return events.filter((event) => event.type !== "offerChanged" || event.playerId === viewerId);
}
