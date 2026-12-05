import type { FilterArtist } from "@draft/api";
import { artists } from "../api/endpoints.ts";

/**
 * Every artist's genres and decades, for the room settings to count what each choice has
 * enough artists for. Loaded once in the browser, when a settings form first needs it.
 */
class RoomFiltersState {
  /** Null until it has loaded, and undefined when the API couldn't say. */
  artists = $state<readonly FilterArtist[] | null | undefined>(null);
  #loading: Promise<void> | undefined;

  load(): Promise<void> {
    this.#loading ??= this.#fetch();
    return this.#loading;
  }

  async #fetch() {
    try {
      this.artists = (await artists().filters()).artists;
    } catch {
      // Saving the settings still checks there are enough artists.
      this.artists = undefined;
    }
  }
}

export const roomFilters = new RoomFiltersState();
