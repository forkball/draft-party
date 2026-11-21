import { GENRES, type Genre } from "@draft/api";
import { artists } from "./api.ts";

/**
 * The genres a room can pick: the API leaves out any without enough artists for a full room.
 * Loaded once in the browser, when a settings form first needs it.
 */
class RoomGenresState {
  /** Null until it has loaded. */
  list = $state<Genre[] | null>(null);
  #loading: Promise<void> | undefined;

  load(): Promise<void> {
    this.#loading ??= this.#fetch();
    return this.#loading;
  }

  async #fetch() {
    try {
      this.list = (await artists().genres()).genres;
    } catch {
      // Offer them all: creating the room still checks there are enough artists.
      this.list = [...GENRES];
    }
  }
}

export const roomGenres = new RoomGenresState();
