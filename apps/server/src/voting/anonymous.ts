import type { PlayerColor } from "@draft/api";
import { anonymousLabel, anonymousOrder } from "@draft/game";

/**
 * Lineups as someone who isn't a player sees them while voting is open: each
 * player's name replaced by a label like "Lineup A", in the label order, and no
 * color, which a voter who saw the lobby could tell them apart by. Outside voters
 * judge the lineups, not whose friend drafted them.
 */
export function anonymize<
  T extends { playerId: string; displayName: string; color: PlayerColor | null },
>(roomId: string, lineups: readonly T[]): T[] {
  const order = anonymousOrder(
    roomId,
    lineups.map((lineup) => lineup.playerId),
  );
  return order.map((playerId, index) => ({
    ...lineups.find((lineup) => lineup.playerId === playerId)!,
    displayName: anonymousLabel(index),
    color: null,
  }));
}
