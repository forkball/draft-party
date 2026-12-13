import { DECADES, type Decade, type DeezerCheck } from "@draft/festival";
import { z } from "zod";
import { ArtistNameOrLinkSchema, ArtistNameSchema } from "./artist-names.ts";
import { GenreNameSchema, TierSchema } from "./catalog.ts";

/** What an artist's latest import said about them. */
export interface ImportedArtist {
  name: string;
  /** Null for an artist the catalog had before imports were recorded. */
  listeners: number | null;
  genres: string[];
  /** Their Deezer artist ID, or null when the import matched none. */
  deezerId: number | null;
}

/** What admins decided about an artist, over what the import says. */
export interface ArtistDecisions {
  /** Their name, when it isn't the import's. */
  name: string | null;
  /** Their genres, when they aren't the import's. */
  genres: string[] | null;
  /** Their decades, when they aren't the ones their top tracks' years give. */
  decades: number[] | null;
  /** The tier they're pinned to, whatever their popularity says. */
  tier: number | null;
  /** Their Deezer artist ID, when the import's is wrong or missing, or to confirm it. */
  deezerId: number | null;
  /** In the catalog even when no import has them. */
  added: boolean;
  /** Out of the catalog even when the import has them. */
  removed: boolean;
}

/** An artist as an admin edits them, in the catalog or not. */
export interface AdminArtist {
  id: string;
  /** The name players see. */
  name: string;
  /** The genres players see. */
  genres: string[];
  /** The tier a draft puts them in now, or null when they're out of the catalog. */
  tier: number | null;
  /** The Deezer artist ID players' samples come from, or null for none. */
  deezerId: number | null;
  /** Why an admin should check their Deezer page, or null when there's nothing to check. */
  deezerCheck: AdminDeezerCheck | null;
  /**
   * Their popularity on Last.fm, the square root of listeners times scrobbles, which ranks them
   * into a tier unless one is pinned. Null when unknown.
   */
  listeners: number | null;
  /** The decades rooms that draft by decade find them in: an admin's, or else `trackDecades`. */
  decades: Decade[];
  /** The decades their top tracks are from. Empty until their years are looked up. */
  trackDecades: Decade[];
  /** Whether the latest import has them. */
  imported: boolean;
  /** What the import said, or null for an artist only admins have added. */
  lastfm: ImportedArtist | null;
  decisions: ArtistDecisions;
}

/** `GET /api/admin/artists`: every artist, in the catalog or not, and the genres to pick from. */
export interface AdminArtistsResponse {
  artists: AdminArtist[];
  genres: string[];
}

export type ArtistField = keyof ArtistDecisions;
export type ArtistFieldValue = ArtistDecisions[ArtistField];

/** One field an edit changed. */
export interface ArtistFieldChange {
  field: ArtistField;
  before: ArtistFieldValue;
  after: ArtistFieldValue;
}

/** One change to an artist, as their history lists it. */
export interface ArtistEditView {
  id: number;
  createdAt: string;
  /** The admin's username, or null when nobody recorded who. */
  by: string | null;
  /** The suggestion it accepted, or whose acceptance it undid. */
  suggestionId: string | null;
  /** Whether it undid an earlier edit. */
  isUndo: boolean;
  /** Whether a later edit undid it. */
  undone: boolean;
  changes: ArtistFieldChange[];
}

export { deezerArtistUrl, parseDeezerId, type DeezerCheck } from "@draft/festival";

/** Why an admin should check an artist's Deezer page: the backfill's reason, or that there's none. */
export type AdminDeezerCheck = DeezerCheck | "not-found";

/** A Deezer artist ID, as in `https://www.deezer.com/artist/399`. */
export const DeezerIdSchema = z.int().positive();

/**
 * `PATCH /api/admin/artists/:id`: what to change, leaving out what stays. Null puts back the
 * import's name, genres or Deezer ID, lets their top tracks decide their decades, or lets
 * their popularity decides their tier.
 */
export const EditArtistRequestSchema = z
  .strictObject({
    name: ArtistNameSchema.nullable().optional(),
    genres: z.array(GenreNameSchema).max(3, "can have at most 3").nullable().optional(),
    /** Kept in `DECADES` order without repeats. */
    decades: z
      .array(z.literal(DECADES))
      .min(1, "needs at least 1")
      .transform((chosen) => DECADES.filter((d) => chosen.includes(d)))
      .nullable()
      .optional(),
    tier: TierSchema.nullable().optional(),
    deezerId: DeezerIdSchema.nullable().optional(),
    /** Whether they're in the catalog. */
    listed: z.boolean().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, "Change at least one thing");
export type EditArtistRequest = z.input<typeof EditArtistRequestSchema>;

/** `POST /api/admin/artists`: an artist to add, in a tier. */
export const AddArtistRequestSchema = z.strictObject({
  /** Their name, or a link to their page on Last.fm. */
  name: ArtistNameOrLinkSchema,
  /** Leave it out to have their popularity on Last.fm set it, when Last.fm knows them. */
  tier: TierSchema.optional(),
});
export type AddArtistRequest = z.input<typeof AddArtistRequestSchema>;
