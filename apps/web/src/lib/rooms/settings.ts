import {
  inPool,
  type Decade,
  type FilterArtist,
  type Genre,
  type RoomSettings,
  type RoomSettingsPatch,
} from "@draft/api";
import { maxPlayersForPoolSize } from "@draft/game";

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

/** What each choice means for the share link, where the owner opens voting up. */
export const AUDIENCE_HINTS: Record<RoomSettings["votingAudience"], string> = {
  players:
    "Only the people who drafted. Anyone else who opens the link can't vote or see the lineups.",
  link: "Anyone you send the link to. They see the lineups without names until voting ends.",
  public:
    "Anyone at all: the page can show up in search results. They see the lineups without names until voting ends.",
};

export const GENRE_LABELS: Record<Genre, string> = {
  pop: "Pop",
  rock: "Rock",
  indie: "Indie",
  "hip-hop": "Hip-hop",
  rnb: "R&B",
  electronic: "Electronic",
  folk: "Folk",
  jazz: "Jazz",
};

/** The room's genres for people to read: "Any genre" when it drafts from the whole catalog. */
export function genresLabel(genres: readonly Genre[]): string {
  return genres.length === 0 ? "Any genre" : genres.map((g) => GENRE_LABELS[g]).join(", ");
}

/** A decade for people to read: "1980s". */
export const decadeLabel = (decade: Decade): string => `${decade}s`;

/** The room's decades for people to read: "Any decade" when it drafts from all of them. */
export function decadesLabel(decades: readonly Decade[]): string {
  return decades.length === 0 ? "Any decade" : decades.map(decadeLabel).join(", ");
}

/** Who votes, as the end of a sentence: "Players vote". */
const AUDIENCE_VOTES: Record<RoomSettings["votingAudience"], string> = {
  players: "Players vote",
  link: "Anyone with the link votes",
  public: "Anyone votes",
};

/**
 * A room's settings in a few words each, for people deciding whether to join:
 * "Rock", "Any decade", "$50 budget", "3 skips", "Players vote".
 */
export function settingsBrief(settings: RoomSettings): string[] {
  return [
    genresLabel(settings.genres),
    // An API older than the web app (a preview against production) sends no decades.
    decadesLabel(settings.decades ?? []),
    `$${settings.budget} budget`,
    `${settings.skipsPerPlayer} ${settings.skipsPerPlayer === 1 ? "skip" : "skips"}`,
    AUDIENCE_VOTES[settings.votingAudience],
  ];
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
  return patch as RoomSettingsPatch;
}
