import { PlayerColorSchema, type PlayerColor } from "@draft/api";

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

/**
 * The CSS color, from the theme in `app.css`, so it follows light and dark. Without one,
 * as while names are hidden, the accent.
 */
export const colorValue = (color: PlayerColor | null) =>
  color ? `var(--player-${color})` : "var(--primary)";

/**
 * A marker in a player's color with text on it: a tint of the color with a ring of it.
 * No text color reads on all eight in light and dark (white on yellow, say), so the text
 * keeps the page's.
 */
export const colorMarkStyle = (color: PlayerColor) =>
  `background-color: color-mix(in oklch, ${colorValue(color)} 30%, transparent); ` +
  `box-shadow: inset 0 0 0 2px ${colorValue(color)}`;

export function isPlayerColor(value: unknown): value is PlayerColor {
  return PlayerColorSchema.safeParse(value).success;
}

/** Each player's color by player ID, for screens that only have IDs, like the draft. */
export function colorsById(
  players: readonly { playerId: string; color: PlayerColor | null }[],
): Record<string, PlayerColor | null> {
  return Object.fromEntries(players.map((player) => [player.playerId, player.color]));
}
