import { artists } from "../api/endpoints.ts";
import { ALL_ROOM_GENRES, type RoomGenre } from "./settings.ts";

/**
 * The genres a room can pick: the API leaves out any without enough artists for 2 players.
 * Loaded once in the browser, when a settings form first needs it.
 */
class RoomGenresState {
  /** Null until it has loaded. */
  list = $state<readonly RoomGenre[] | null>(null);
  #loading: Promise<void> | undefined;

  load(): Promise<void> {
    this.#loading ??= this.#fetch();
    return this.#loading;
  }

  async #fetch() {
    try {
      const { genres, maxPlayers } = await artists().genres();
      this.list = genres.map((genre) => ({ genre, maxPlayers: maxPlayers[genre]! }));
    } catch {
      // Offer them all: saving the settings still checks there are enough artists.
      this.list = ALL_ROOM_GENRES;
    }
  }
}

export const roomGenres = new RoomGenresState();
