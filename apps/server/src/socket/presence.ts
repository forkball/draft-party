/**
 * Who's connected to each room, counted per player, because a player can have
 * the room open in several tabs. `add` and `remove` say whether the list of
 * connected players changed, which is when the room server announces it.
 */
export class Presence {
  readonly #rooms = new Map<string, Map<string, number>>();

  /** Counts one more socket for the player. True if it's their first. */
  add(code: string, playerId: string): boolean {
    const players = this.#rooms.get(code) ?? new Map<string, number>();
    this.#rooms.set(code, players);
    const count = (players.get(playerId) ?? 0) + 1;
    players.set(playerId, count);
    return count === 1;
  }

  /** Counts one socket fewer for the player. True if it was their last. */
  remove(code: string, playerId: string): boolean {
    const players = this.#rooms.get(code);
    const count = players?.get(playerId);
    if (!players || count === undefined) return false;
    if (count > 1) {
      players.set(playerId, count - 1);
      return false;
    }
    players.delete(playerId);
    if (players.size === 0) this.#rooms.delete(code);
    return true;
  }

  /** The players with at least one socket in the room, in the order they connected. */
  connected(code: string): string[] {
    return [...(this.#rooms.get(code)?.keys() ?? [])];
  }
}
