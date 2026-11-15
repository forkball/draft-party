import type { RoomSettings, RoomSettingsPatch } from "@draft/api";

export const VISIBILITY_LABELS: Record<RoomSettings["visibility"], string> = {
  private: "Private: only people with the link or code",
  public: "Public: listed on the home page",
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

/** The settings that differ from `before`, so a save sends only what the owner changed. */
export function changedSettings(before: RoomSettings, after: RoomSettings): RoomSettingsPatch {
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(after) as (keyof RoomSettings)[]) {
    if (after[key] !== before[key]) patch[key] = after[key];
  }
  return patch as RoomSettingsPatch;
}
