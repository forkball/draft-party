import {
  GENRES,
  MAX_PLAYERS,
  type Genre,
  type RoomSettings,
  type RoomSettingsPatch,
} from "@draft/api";

/** A genre a room can pick, and the most players it has enough artists for on its own. */
export interface RoomGenre {
  genre: Genre;
  maxPlayers: number;
}

/** Every genre, each assumed to fill a full room: what to offer when the API can't say. */
export const ALL_ROOM_GENRES: readonly RoomGenre[] = GENRES.map((genre) => ({
  genre,
  maxPlayers: MAX_PLAYERS,
}));

export const VISIBILITY_LABELS: Record<RoomSettings["visibility"], string> = {
  private: "Private",
  public: "Public",
};

/** Short enough for the settings dropdown, which is half the width of a phone screen. */
export const AUDIENCE_OPTIONS: Record<RoomSettings["votingAudience"], string> = {
  players: "Players only",
  link: "Friends",
  public: "Public",
};

/** The same choices, spelled out for the read-only summary. */
export const AUDIENCE_LABELS: Record<RoomSettings["votingAudience"], string> = {
  players: "Players only",
  link: "Friends: anyone with the link",
  public: "Public: anyone browsing",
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

/** The first `max` of a room's genres, for a line too narrow for all of them, and how many are left. */
export function firstGenres(
  genres: readonly Genre[],
  max = 2,
): { shown: readonly Genre[]; more: number } {
  return { shown: genres.slice(0, max), more: Math.max(genres.length - max, 0) };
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
