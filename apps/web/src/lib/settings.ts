import type { Genre, RoomSettings, RoomSettingsPatch } from "@draft/api";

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

/**
 * The room's genres in a line too narrow for all of them: the first `shown`, and how many
 * more there are. `more` is 0 when they all fit. One by default, because a phone's line can
 * cut even two names short, and the count is what says there are more.
 */
export function shortGenres(genres: readonly Genre[], shown = 1): { label: string; more: number } {
  if (genres.length <= shown) return { label: genresLabel(genres), more: 0 };
  return { label: genresLabel(genres.slice(0, shown)), more: genres.length - shown };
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
