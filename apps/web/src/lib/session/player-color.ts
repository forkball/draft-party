import type { PlayerColor } from "@draft/api";
import { isPlayerColor } from "../players/colors.ts";

/** Where the browser remembers the color the player last picked, to ask for it in the next room. */
export const PLAYER_COLOR_KEY = "draft-party:player-color";

// Like the display name, only a convenience: storage that fails, or holds a color that has
// since left the palette, just means no preference.

export function loadPlayerColor(): PlayerColor | undefined {
  try {
    const stored = localStorage.getItem(PLAYER_COLOR_KEY);
    return isPlayerColor(stored) ? stored : undefined;
  } catch {
    return undefined;
  }
}

export function savePlayerColor(color: PlayerColor) {
  try {
    localStorage.setItem(PLAYER_COLOR_KEY, color);
  } catch {
    // Not remembered, that's all.
  }
}
