import { DEFAULT_ROOM_SETTINGS, type AdminArtist, type RoomView } from "@draft/api";
import { ApiError, type ApiErrorCode } from "#lib/api/client.ts";

export function roomView(overrides: Partial<RoomView> = {}): RoomView {
  return {
    code: "K7MPQ2",
    status: "lobby",
    settings: { ...DEFAULT_ROOM_SETTINGS },
    players: [
      { playerId: "p1", displayName: "Ana", color: "blue", isOwner: true, ready: true },
      { playerId: "p2", displayName: "Ben", color: "orange", isOwner: false, ready: true },
    ],
    maxPlayers: 4,
    createdAt: "2026-11-15T12:00:00.000Z",
    you: { playerId: "p1", joined: true, isOwner: true },
    ...overrides,
  };
}

export const apiError = (status: number, code: ApiErrorCode) => new ApiError(status, code, "raw");

/** An imported artist as admins edit them, in tier 1 with no admin changes. */
export function adminArtist(id: string, overrides: Partial<AdminArtist> = {}): AdminArtist {
  const name = id.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    id,
    name,
    genres: [],
    tier: 1,
    deezerId: null,
    deezerCheck: null,
    listeners: 1000,
    decades: [],
    trackDecades: [],
    imported: true,
    lastfm: { name, listeners: 1000, genres: [], deezerId: null },
    decisions: {
      name: null,
      genres: null,
      decades: null,
      tier: null,
      deezerId: null,
      added: false,
      removed: false,
    },
    ...overrides,
  };
}
