import {
  ALL_VOTED_GRACE_SEC,
  type Decade,
  type FilterArtist,
  type Genre,
  type RoomSettings,
  type RoomSettingsPatch,
} from "@draft/api";
import { decadeLabel, GENRE_LABELS, tierLabel } from "@draft/festival";
import { inPool, maxPlayersForPoolSize, TIER_COUNT, type TierOrder } from "@draft/game";

/**
 * The most players a room with these genres and decades has enough artists for, counted the
 * way the API counts a room's pool.
 */
export function playersFor(
  artists: readonly FilterArtist[],
  genres: readonly Genre[],
  decades: readonly Decade[],
): number {
  return maxPlayersForPoolSize(
    artists.filter((artist) => inPool(artist, { genres, decades })).length,
  );
}

/**
 * The room's tier order, as it reads on the settings form. An API older than the web app (a
 * preview against production) sends none, and drafts from the headliners.
 */
export const tierOrderOf = (settings: { tierOrder?: TierOrder }): TierOrder =>
  settings.tierOrder ?? "topDown";

/** The first and the last tier a draft with this order puts up. */
const tierEnds = (order: TierOrder): [first: number, last: number] =>
  order === "topDown" ? [1, TIER_COUNT] : [TIER_COUNT, 1];

const pluralTier = (tier: number) => `${tierLabel(tier)}s`;

export const TIER_ORDER_LABELS: Record<TierOrder, string> = {
  bottomUp: `${pluralTier(tierEnds("bottomUp")[0])} first`,
  topDown: `${pluralTier(tierEnds("topDown")[0])} first`,
};

/** How the draft moves through the tiers, for the rundown in the lobby. */
export function tierOrderRule(order: TierOrder): string {
  const [first, last] = tierEnds(order);
  const [firsts, lasts] = [first, last].map((tier) => pluralTier(tier).toLowerCase());
  return `Artists come up in ${TIER_COUNT} rounds, ${firsts} first and ${lasts} last. Each round has a set number of artists, so win one before it ends or that slot stays empty.`;
}

export const VISIBILITY_LABELS: Record<RoomSettings["visibility"], string> = {
  private: "Private",
  public: "Public",
};

/** Short enough for the settings dropdown, which is half the width of a phone screen. */
export const AUDIENCE_OPTIONS: Record<RoomSettings["votingAudience"], string> = {
  players: "Players only",
  link: "With the link",
  public: "Public",
};

/** The same choices, spelled out for the read-only summary. */
export const AUDIENCE_LABELS: Record<RoomSettings["votingAudience"], string> = {
  players: "Players only",
  link: "Anyone with the link",
  public: "Public: anyone browsing",
};

/** The same choices in the share dialog, where there's room to spell them out. */
export const AUDIENCE_CHOICES: Record<RoomSettings["votingAudience"], string> = {
  players: "Players only",
  link: "Anyone with the link",
  public: "Public",
};

/**
 * What happens in a players-only vote once every player is done, for the room
 * owner where they choose who votes. Only owners are told: players just see the
 * time left.
 */
export const PLAYERS_ONLY_EARLY_END = `Once every player has voted or abstained, voting ends ${ALL_VOTED_GRACE_SEC} seconds later.`;

/** What each choice means for the share link, where the owner opens voting up. */
export const AUDIENCE_HINTS: Record<RoomSettings["votingAudience"], string> = {
  players: `Only the people who drafted. Anyone else who opens the link can't vote or see the lineups. ${PLAYERS_ONLY_EARLY_END}`,
  link: "Anyone you send the link to. They see the lineups without names until voting ends.",
  public:
    "Anyone at all: the page can show up in search results. They see the lineups without names until voting ends.",
};

/** The room's genres for people to read: "Any genre" when it drafts from the whole catalog. */
export function genresLabel(genres: readonly Genre[]): string {
  return genres.length === 0 ? "Any genre" : genres.map((g) => GENRE_LABELS[g]).join(", ");
}

/** The room's decades for people to read: "Any decade" when it drafts from all of them. */
export function decadesLabel(decades: readonly Decade[]): string {
  return decades.length === 0 ? "Any decade" : decades.map(decadeLabel).join(", ");
}

/** The first `max` labels, for a line too narrow for all of them, and how many are left. */
export function firstLabels(
  labels: readonly string[],
  max = 2,
): { shown: readonly string[]; more: number } {
  return { shown: labels.slice(0, max), more: Math.max(labels.length - max, 0) };
}

type SettingValue = RoomSettings[keyof RoomSettings];

function sameValue(a: SettingValue, b: SettingValue): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, i) => value === b[i]);
  }
  return a === b;
}

/** The settings most rooms change, shown up front when creating one. The rest are folded away. */
const UP_FRONT_SETTINGS: readonly (keyof RoomSettings)[] = [
  "maxPlayers",
  "genres",
  "decades",
  "display",
];

/** Which settings a form shows: all of them, the ones up front, or the rest. */
export type SettingsPart = "all" | "upFront" | "rest";

export const inPart = (part: SettingsPart, key: keyof RoomSettings): boolean =>
  part === "all" || UP_FRONT_SETTINGS.includes(key) === (part === "upFront");

/** The settings that differ from `before`, so a save sends only what the owner changed. */
export function changedSettings(before: RoomSettings, after: RoomSettings): RoomSettingsPatch {
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(after) as (keyof RoomSettings)[]) {
    if (!sameValue(after[key], before[key])) {
      // A copy: `after` may be a Svelte state proxy.
      const value = after[key];
      patch[key] = Array.isArray(value) ? [...value] : value;
    }
  }
  return patch;
}
