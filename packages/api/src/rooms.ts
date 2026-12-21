import { DECADES, GENRES } from "@draft/festival";
import {
  AUCTION_SETTINGS,
  DEFAULT_MAX_PLAYERS,
  DEFAULT_TIER_ORDER,
  DISPLAY_NAME_MAX,
  LINEUP_NAME_MAX,
  MAX_PLAYERS,
  MIN_PLAYERS,
  TIER_ORDERS,
} from "@draft/game";
import { z } from "zod";

export { DECADES, GENRES, type Decade, type Genre } from "@draft/festival";
export { DEFAULT_MAX_PLAYERS, MAX_PLAYERS, MIN_PLAYERS } from "@draft/game";

const { budget, openTimeoutSec, bidTimeoutSec, skipsPerPlayer } = AUCTION_SETTINGS;

/** How long voting stays open, in hours: from an hour to a week. */
export const VOTING_WINDOW_HOURS = { min: 1, max: 168, default: 24 } as const;

/** Room codes use characters that can't be mistaken for each other: no 0/O or 1/I/L. */
export const ROOM_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const ROOM_CODE_LENGTH = 6;

/** A room code as typed by a person: surrounding spaces and lowercase are fine. */
export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`), "must be a room code");

export const RoomStatusSchema = z.enum(["lobby", "drafting", "voting", "closed"]);
export type RoomStatus = z.infer<typeof RoomStatusSchema>;

// Invisible format characters (Unicode Cf) let a name look blank, look like someone
// else's, or reverse the text around it. A few are part of real writing, so those are
// allowed in exactly the places they do something visible:
//  - ZWJ joins the parts of one emoji (👨‍👩‍👧‍👦, 🏳️‍🌈), so only between two emoji.
//  - ZWNJ is part of Persian spelling, so only between two Arabic-script letters.
//  - Tag characters spell the flag of England, Scotland and Wales (🏴 + tags + cancel tag).
const ALLOWED_FORMAT_CHARACTERS = new RegExp(
  [
    String.raw`(?<=\p{Extended_Pictographic}[\u{FE0F}\p{Emoji_Modifier}]*)\u{200D}(?=\p{Extended_Pictographic})`,
    String.raw`(?<=\p{Script=Arabic})\u{200C}(?=\p{Script=Arabic})`,
    String.raw`(?<=\u{1F3F4})[\u{E0020}-\u{E007E}]+\u{E007F}`,
  ].join("|"),
  "gu",
);

const hasDisallowedFormatCharacters = (name: string) =>
  /\p{Cf}/u.test(name.replace(ALLOWED_FORMAT_CHARACTERS, ""));

/**
 * Cleans up a name that was stored before the rules were as strict: drops control and
 * disallowed format characters and trims. For showing a stored name again, such as filling
 * in a form with it; new names go through `DisplayNameSchema`, which rejects them instead.
 */
export function sanitizeDisplayName(name: string): string {
  // Tried in order at each position, so an allowed character is matched (and kept) before
  // the catch-all for the ones to drop.
  const keepOrDrop = new RegExp(`(${ALLOWED_FORMAT_CHARACTERS.source})|\\p{Cc}|\\p{Cf}`, "gu");
  return name
    .normalize("NFC")
    .replace(keepOrDrop, (_, allowed: string | undefined) => allowed ?? "")
    .trim();
}

/**
 * A name a player types, up to `max` characters: NFC-normalized and trimmed, not empty, with
 * no control characters and no invisible format characters (see above).
 */
function typedNameSchema(max: number) {
  return z
    .string()
    .transform((name) => name.normalize("NFC").trim())
    .pipe(
      z
        .string()
        .min(1, "can't be empty")
        .max(max, `must be at most ${max} characters`)
        .regex(/^[^\p{Cc}]*$/u, "can't contain control characters")
        .refine(
          (name) => !hasDisallowedFormatCharacters(name),
          "can't contain invisible characters",
        ),
    );
}

/** A player's name in one room, up to `DISPLAY_NAME_MAX` characters. */
export const DisplayNameSchema = typedNameSchema(DISPLAY_NAME_MAX);

/** The name a player gives their lineup (their festival) once the draft ends, up to `LINEUP_NAME_MAX` characters. */
export const LineupNameSchema = typedNameSchema(LINEUP_NAME_MAX);

/**
 * The colors a player can pick to stand for them, one for each seat in a full room, so a
 * room never runs out. Unique in a room. In the order a new player gets them when the
 * color they asked for is taken: the first few are the easiest to tell apart. The web
 * app owns what each looks like, for light and dark.
 */
export const PLAYER_COLORS = [
  "blue",
  "orange",
  "green",
  "pink",
  "purple",
  "yellow",
  "teal",
  "red",
] as const;
export const PlayerColorSchema = z.enum(PLAYER_COLORS);
export type PlayerColor = z.infer<typeof PlayerColorSchema>;

/** A room's settings, all set. The owner can change them while the room is in the lobby. */
export const RoomSettingsSchema = z.object({
  /** How many players can join. The owner can't set it below how many are already in. */
  maxPlayers: z.int().min(MIN_PLAYERS).max(MAX_PLAYERS),
  /** Each player's starting budget, in dollars. */
  budget: z.int().min(budget.min).max(budget.max),
  /** How long the auction opener has to make the opening offer. */
  openTimeoutSec: z.int().min(openTimeoutSec.min).max(openTimeoutSec.max),
  /** The bidding countdown, reset by every bid. */
  bidTimeoutSec: z.int().min(bidTimeoutSec.min).max(bidTimeoutSec.max),
  /** How many times each player can skip opening over the whole draft. */
  skipsPerPlayer: z.int().min(skipsPerPlayer.min).max(skipsPerPlayer.max),
  /** Which end of the bill the draft starts from. */
  tierOrder: z.enum(TIER_ORDERS),
  /** Who can vote on the lineups. */
  votingAudience: z.enum(["players", "link", "public"]),
  /** How long voting stays open. */
  votingWindowHours: z.int().min(VOTING_WINDOW_HOURS.min).max(VOTING_WINDOW_HOURS.max),
  /** Public rooms are listed on the home page while they're in the lobby. */
  visibility: z.enum(["private", "public"]),
  /**
   * A shared screen, such as a TV, shows the draft for a group in one place and is the only
   * device that plays artists' samples. Anyone with the code can open it.
   */
  display: z.boolean(),
  /**
   * The genres the pool is drawn from: artists with any of them. Empty means the whole
   * catalog. Kept in `GENRES` order without repeats, so the same choice always compares equal.
   */
  genres: z.array(z.enum(GENRES)).transform((chosen) => GENRES.filter((g) => chosen.includes(g))),
  /**
   * The decades the pool is drawn from: artists with a top track from any of them, among those
   * in its genres. Empty means any decade. Kept in `DECADES` order without repeats, like genres.
   */
  decades: z
    .array(z.literal(DECADES))
    .transform((chosen) => DECADES.filter((d) => chosen.includes(d))),
});
export type RoomSettings = z.infer<typeof RoomSettingsSchema>;

export const DEFAULT_ROOM_SETTINGS: Readonly<RoomSettings> = Object.freeze({
  maxPlayers: DEFAULT_MAX_PLAYERS,
  budget: budget.default,
  openTimeoutSec: openTimeoutSec.default,
  bidTimeoutSec: bidTimeoutSec.default,
  skipsPerPlayer: skipsPerPlayer.default,
  tierOrder: DEFAULT_TIER_ORDER,
  votingAudience: "players",
  votingWindowHours: VOTING_WINDOW_HOURS.default,
  visibility: "private",
  display: false,
  genres: [],
  decades: [],
});

/** Some settings, to change. Unknown keys are rejected rather than ignored. */
export const RoomSettingsPatchSchema = RoomSettingsSchema.partial().strict();
export type RoomSettingsPatch = z.infer<typeof RoomSettingsPatchSchema>;

// --- Requests ---

export const CreateRoomRequestSchema = z.strictObject({
  /**
   * The creator's name as a player. Without one, the creator hosts the room from its shared
   * display and takes no seat, so the room's shared display is on and stays on.
   */
  displayName: DisplayNameSchema.optional(),
  /** The color you'd like. The creator always gets it; without one, they get the first. */
  color: PlayerColorSchema.optional(),
  settings: RoomSettingsPatchSchema.optional(),
});
export type CreateRoomRequest = z.input<typeof CreateRoomRequestSchema>;

export const JoinRoomRequestSchema = z.strictObject({
  displayName: DisplayNameSchema,
  /** The color you'd like. When someone in the room has it, or without one, you get the first free one. */
  color: PlayerColorSchema.optional(),
});
export type JoinRoomRequest = z.input<typeof JoinRoomRequestSchema>;

export type UpdateRoomSettingsRequest = z.input<typeof RoomSettingsPatchSchema>;

/**
 * `PATCH /api/rooms/:code/players/me`: say you're ready to start, or take it back, and
 * change your color. At least one of them.
 */
export const UpdatePlayerRequestSchema = z
  .strictObject({ ready: z.boolean().optional(), color: PlayerColorSchema.optional() })
  .refine((body) => Object.keys(body).length > 0, "Change at least one thing");
export type UpdatePlayerRequest = z.input<typeof UpdatePlayerRequestSchema>;

// --- Responses ---

export interface RoomPlayer {
  playerId: string;
  displayName: string;
  /** The color that stands for them. `null` while their name is hidden from you, during voting. */
  color: PlayerColor | null;
  isOwner: boolean;
  /**
   * Whether they've said they're ready for the draft to start. Always true for
   * the owner, who says so by starting it. Changing a setting clears it.
   */
  ready: boolean;
}

/** A room, as `GET /api/rooms/:code` and the lobby endpoints return it. */
export interface RoomView {
  code: string;
  status: RoomStatus;
  settings: RoomSettings;
  /** In the order they joined. The owner is first, unless they host from the shared display. */
  players: RoomPlayer[];
  /** The same as `settings.maxPlayers`. */
  maxPlayers: number;
  /** ISO 8601. */
  createdAt: string;
  /**
   * Only when the request carried a guest token. An owner who hasn't `joined` hosts the room
   * from its shared display.
   */
  you?: { playerId: string; joined: boolean; isOwner: boolean };
}

/**
 * A room as it appears in a list: `GET /api/me/rooms` (your active rooms, so
 * never `closed`) and `GET /api/lobbies`.
 */
export interface RoomSummary {
  code: string;
  status: RoomStatus;
  /** How many players have joined. */
  players: number;
  maxPlayers: number;
  /** Only in "your rooms". */
  isOwner?: boolean;
  /** Only in "your rooms": you own it without a seat, and host it from its shared display. */
  hosting?: true;
}
