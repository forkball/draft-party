import { DECADES, GENRES, isInDecade, type Decade, type Genre } from "@draft/festival";
import { TIER_COUNT } from "@draft/game";
import { z } from "zod";

/** An artist in the catalog, as anyone can browse it. */
export interface CatalogArtist {
  id: string;
  name: string;
  /** The tier the artist lands in when a draft starts: 1 is the headliners. */
  tier: number;
  /** Most fitting first. Empty when the catalog has none for them. */
  genres: Genre[];
}

/** An artist as the room settings count them: only what a room can filter by. */
export interface FilterArtist {
  genres: Genre[];
  decades: Decade[];
}

/**
 * `GET /api/filters`: every artist in the catalog, without names, so the room settings can
 * count how many players any choice of genres and decades has enough artists for.
 */
export interface FiltersResponse {
  artists: FilterArtist[];
}

/** Whether a genre is on the list. One can drop off it after an import or an edit used it. */
export const isGenre = (genre: string): genre is Genre =>
  (GENRES as readonly string[]).includes(genre);

/** An artist in the server's catalog, with what a room filters them by. */
export interface FilterableArtist {
  genres: Genre[];
  /** The years their top tracks first came out. */
  years?: number[];
  /** An admin's decades, over the ones their `years` give. */
  decades?: Decade[];
}

/**
 * An artist as a room filters them, with `inPool` and `poolFor` from `@draft/game`: their
 * genres, and the decades an admin put them in, or else those their top tracks are from.
 */
export function filterArtist(artist: FilterableArtist): FilterArtist {
  return {
    genres: artist.genres,
    decades: artist.decades ?? DECADES.filter((decade) => isInDecade(artist.years, decade)),
  };
}

export const TierSchema = z.int().min(1).max(TIER_COUNT);

/** An artist's catalog id, as `GET /api/artists` lists it. */
export const ArtistIdSchema = z.string().min(1).max(100);

/** A genre, as the server's list names it. */
export const GenreNameSchema = z.string().min(1).max(30);
