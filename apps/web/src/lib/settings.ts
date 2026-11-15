import type { RoomSettings, RoomSettingsPatch } from "@draft/api";

export const VISIBILITY_LABELS: Record<RoomSettings["visibility"], string> = {
  private: "Private: only people with the link or code",
  public: "Public: listed on the home page",
};

export const AUDIENCE_LABELS: Record<RoomSettings["votingAudience"], string> = {
  players: "Players only",
  link: "Anyone with the link",
  public: "Everyone",
};

/** The settings that differ from `before`, so a save sends only what the owner changed. */
export function changedSettings(before: RoomSettings, after: RoomSettings): RoomSettingsPatch {
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(after) as (keyof RoomSettings)[]) {
    if (after[key] !== before[key]) patch[key] = after[key];
  }
  return patch as RoomSettingsPatch;
}
