import { anonymousLabel, anonymousOrder } from "@draft/game";

/**
 * Lineups as someone who isn't a player sees them while voting is open: each
 * player's name replaced by a label like "Lineup A", in the label order. Outside
 * voters judge the lineups, not whose friend drafted them.
 */
export function anonymize<T extends { playerId: string; displayName: string }>(
  roomId: string,
  lineups: readonly T[],
): T[] {
  const order = anonymousOrder(
    roomId,
    lineups.map((lineup) => lineup.playerId),
  );
  return order.map((playerId, index) => ({
    ...lineups.find((lineup) => lineup.playerId === playerId)!,
    displayName: anonymousLabel(index),
  }));
}
