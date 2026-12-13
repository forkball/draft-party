import { GENRES, type Genre } from "@draft/festival";
import { z } from "zod";
import { ArtistNameSchema } from "./artist-names.ts";
import { ArtistIdSchema, TierSchema } from "./catalog.ts";

/** Free text explaining a suggestion. Line breaks are fine; other control characters aren't. */
export const SuggestionNoteSchema = z
  .string()
  .trim()
  .min(1, "can't be empty")
  .max(500, "must be at most 500 characters")
  .regex(/^(?:[^\p{Cc}]|[\t\n\r])*$/u, "can't contain control characters");

/** The genres someone thinks an artist has: 1–3 from the list, most fitting first. */
export const SuggestedGenresSchema = z
  .array(z.enum(GENRES))
  .min(1, "needs at least 1")
  .max(3, "can have at most 3")
  .refine((genres) => new Set(genres).size === genres.length, "lists a genre twice");

export const ARTIST_SUGGESTION_KINDS = ["tier", "add", "remove", "genres", "other"] as const;
export type ArtistSuggestionKind = (typeof ARTIST_SUGGESTION_KINDS)[number];

/**
 * A player's suggestion for the catalog: move an artist to another tier, add an
 * artist, remove one, change their genres, or anything else (a wrong name, a duplicate).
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
    kind: z.literal("remove"),
    artistId: ArtistIdSchema,
    note: SuggestionNoteSchema.optional(),
  }),
  z.strictObject({
    kind: z.literal("genres"),
    artistId: ArtistIdSchema,
    /** Must differ from the artist's current genres. */
    genres: SuggestedGenresSchema,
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

export const ARTIST_SUGGESTION_STATUSES = ["open", "accepted", "declined"] as const;
export const ArtistSuggestionStatusSchema = z.enum(ARTIST_SUGGESTION_STATUSES);
export type ArtistSuggestionStatus = z.infer<typeof ArtistSuggestionStatusSchema>;

/** What an accepted suggestion's change to the catalog amounts to now. */
export interface SuggestionEffect {
  /**
   * Whether the change still stands: no later edit undid it, and the artist is still in the
   * catalog (or, for a removal, still out of it).
   */
  inEffect: boolean;
  /** The artist's tier now, or null when they aren't in the catalog. */
  tier: number | null;
}

/** A suggestion as an admin reviews it. */
export interface ArtistSuggestionView {
  id: string;
  kind: ArtistSuggestionKind;
  /** The catalog artist it's about, if any. */
  artistId: string | null;
  /** The artist's name when it was made, or the name of the artist to add. */
  artistName: string | null;
  /** The artist's tier when it was made: the catalog moves on. */
  currentTier: number | null;
  suggestedTier: number | null;
  /** For a genre change: the artist's genres when it was made, and the suggested ones. */
  currentGenres: Genre[] | null;
  suggestedGenres: Genre[] | null;
  note: string | null;
  status: ArtistSuggestionStatus;
  createdAt: string;
  /** The username of the account that sent it, or null for a guest. */
  submittedBy: string | null;
  /**
   * For an accepted tier change, addition or removal: what its change amounts to now. Null
   * otherwise, and for suggestions accepted before changes were recorded.
   */
  effect: SuggestionEffect | null;
}

/** `GET /api/admin/artist-suggestions?status=…`: one status, newest first. */
export const ListArtistSuggestionsQuerySchema = z.strictObject({
  status: ArtistSuggestionStatusSchema.default("open"),
});

/**
 * Accepting a tier change, an addition or a removal applies it to the catalog, and moving
 * it out of accepted undoes that.
 */
export const UpdateArtistSuggestionRequestSchema = z.strictObject({
  status: ArtistSuggestionStatusSchema,
  /**
   * When accepting a tier change or an addition: the tier to put the artist in, if not the
   * suggested one. An addition suggested without a tier needs it.
   */
  tier: TierSchema.optional(),
});
export type UpdateArtistSuggestionRequest = z.input<typeof UpdateArtistSuggestionRequestSchema>;
