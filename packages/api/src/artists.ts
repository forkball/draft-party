import { TIER_COUNT } from "@draft/game";
import { z } from "zod";

/** An artist in the catalog, as anyone can browse it. */
export interface CatalogArtist {
  id: string;
  name: string;
  /** The tier the artist lands in when a draft starts: 1 is the headliners. */
  tier: number;
}

export const TierSchema = z.int().min(1).max(TIER_COUNT);

/** An artist's catalog id, as `GET /api/artists` lists it. */
export const ArtistIdSchema = z.string().min(1).max(100);

/** The name of an artist someone wants added. */
export const ArtistNameSchema = z
  .string()
  .trim()
  .min(1, "can't be empty")
  .max(100, "must be at most 100 characters")
  .regex(/^[^\p{Cc}]*$/u, "can't contain control characters");

/** Free text explaining a suggestion. Line breaks are fine; other control characters aren't. */
export const SuggestionNoteSchema = z
  .string()
  .trim()
  .min(1, "can't be empty")
  .max(500, "must be at most 500 characters")
  .regex(/^(?:[^\p{Cc}]|[\t\n\r])*$/u, "can't contain control characters");

export const ARTIST_SUGGESTION_KINDS = ["tier", "add", "other"] as const;
export type ArtistSuggestionKind = (typeof ARTIST_SUGGESTION_KINDS)[number];

/**
 * A player's suggestion for the catalog: move an artist to another tier, add an
 * artist, or anything else (a wrong name, a duplicate, an artist to remove).
 */
export const ArtistSuggestionRequestSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("tier"),
    artistId: ArtistIdSchema,
    /** The tier the artist belongs in. Must differ from their current one. */
    tier: TierSchema,
    note: SuggestionNoteSchema.optional(),
  }),
  z.strictObject({
    kind: z.literal("add"),
    name: ArtistNameSchema,
    /** The tier the player thinks they'd land in, if they have a view. */
    tier: TierSchema.optional(),
    note: SuggestionNoteSchema.optional(),
  }),
  z.strictObject({
    kind: z.literal("other"),
    artistId: ArtistIdSchema.optional(),
    note: SuggestionNoteSchema,
  }),
]);
export type ArtistSuggestionRequest = z.input<typeof ArtistSuggestionRequestSchema>;

export interface ArtistSuggestionResponse {
  id: string;
}
