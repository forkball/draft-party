import { PLAYER_COLORS, type PlayerColor } from "@draft/api";

/** How each color is named, for the color picker and screen readers. */
export const COLOR_NAMES: Readonly<Record<PlayerColor, string>> = {
  blue: "Blue",
  orange: "Orange",
  green: "Green",
  pink: "Pink",
  purple: "Purple",
  yellow: "Yellow",
  teal: "Teal",
  red: "Red",
};

/** The CSS color, from the theme in `app.css`, so it follows light and dark. */
export const colorValue = (color: PlayerColor) => `var(--player-${color})`;

export function isPlayerColor(value: unknown): value is PlayerColor {
  return (PLAYER_COLORS as readonly unknown[]).includes(value);
}

/** Each player's color by player ID, for screens that only have IDs, like the draft. */
export function colorsById(
  players: readonly { playerId: string; color: PlayerColor | null }[],
): Record<string, PlayerColor | null> {
  return Object.fromEntries(players.map((player) => [player.playerId, player.color]));
}
