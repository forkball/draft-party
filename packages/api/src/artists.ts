import {
  DECADES,
  GENRES,
  isInDecade,
  type Decade,
  type DeezerCheck,
  type Genre,
} from "@draft/festival";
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

/** What a room's pool is drawn from. Empty lists mean any genre, or any decade. */
export interface PoolFilter {
  genres: readonly Genre[];
  decades: readonly Decade[];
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
 * An artist as a room filters them: their genres, and the decades an admin put them in, or
 * else those their top tracks are from.
 */
export function filterArtist(artist: FilterableArtist): FilterArtist {
  return {
    genres: artist.genres,
    decades: artist.decades ?? DECADES.filter((decade) => isInDecade(artist.years, decade)),
  };
}

/**
 * The artists a room drafts from: those with any of its genres and a top track from any of its
 * decades, so 1980s and rock is 80s rock. Tiers are split within this pool, so a jazz room's
 * headliners are the biggest jazz acts, not whichever jazz acts make the whole catalog's top
 * fifth. The room settings count pools the same way, with `inPool`, from `filterArtist`.
 */
export function poolFor<A extends FilterableArtist>(
  catalog: readonly A[],
  filter: PoolFilter,
): A[] {
  return catalog.filter((artist) => inPool(filterArtist(artist), filter));
}

/** Whether an artist is in the pool of a room with these genres and decades. Empty means any. */
export function inPool(
  artist: { genres: readonly Genre[]; decades: readonly Decade[] },
  { genres, decades }: { genres: readonly Genre[]; decades: readonly Decade[] },
): boolean {
  return (
    (genres.length === 0 || artist.genres.some((genre) => genres.includes(genre))) &&
    (decades.length === 0 || artist.decades.some((decade) => decades.includes(decade)))
  );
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

/**
 * The artist's name from a link to their page on Last.fm, as in
 * `https://www.last.fm/music/Cameron+Winter`, or null when it isn't one. The link holds the
 * name exactly as Last.fm spells it, accents and all, which is how the API looks them up.
 */
export function lastfmArtistName(text: string): string | null {
  // A host and a path, with or without a scheme. Not `URL`: this package runs in the browser and
  // on the server, and its types include neither.
  const link =
    /^(?:[a-z][a-z\d+.-]*:\/\/)?(?:[^@/?#\s]*@)?([^/?#:\s]+)(?::\d+)?(\/[^?#\s]*)?$/i.exec(
      text.trim(),
    );
  if (!link) return null;
  const host = link[1]!.toLowerCase();
  // last.fm and its subdomains, and the old country sites like lastfm.de.
  if (!/(^|\.)last\.fm$/.test(host) && !/^(www\.)?lastfm\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host)) {
    return null;
  }
  // `/music/<name>`, maybe after a language (`/de/music/…`), and past markers like
  // `+noredirect`: a name that starts with "+" is encoded (`%2B44`).
  const segments = (link[2] ?? "").split("/").filter(Boolean);
  const music = segments.indexOf("music");
  const encoded = segments.slice(music + 1).find((segment) => !segment.startsWith("+"));
  if (music === -1 || !encoded) return null;
  try {
    // "+" is a space: a "+" in the name is encoded as %2B.
    const name = encoded.split("+").map(decodeURIComponent).join(" ").trim();
    return name || null;
  } catch {
    return null;
  }
}

/** An artist's name, or a link to their page on Last.fm, which is read for their name. */
export const ArtistNameOrLinkSchema = z
  .string()
  .trim()
  .max(500, "must be at most 500 characters")
  .transform((text) => lastfmArtistName(text) ?? text)
  .pipe(ArtistNameSchema);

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

/** A genre, as the server's list names it. */
export const GenreNameSchema = z.string().min(1).max(30);

export { deezerArtistUrl, parseDeezerId, type DeezerCheck } from "@draft/festival";

/** Why an admin should check an artist's Deezer page: the backfill's reason, or that there's none. */
export type AdminDeezerCheck = DeezerCheck | "not-found";

/**
 * `GET /api/artists/:id/sample`: the 30-second preview of the artist's top track on Deezer.
 * Deezer's links expire after a few minutes, so ask for one when it's about to play.
 */
export interface SampleTrack {
  /** The MP3. */
  previewUrl: string;
  /** The track's title. */
  track: string;
  /** The track's page on Deezer, for credit. */
  trackUrl: string;
}

export interface ArtistSample extends SampleTrack {
  /** Their next top tracks with a preview, to play when this one ends, so a long auction isn't silent. */
  next: SampleTrack[];
}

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
