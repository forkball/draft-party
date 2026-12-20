import {
  DEFAULT_ROOM_SETTINGS,
  type AdminArtist,
  type ResultsResponse,
  type RoomView,
} from "@draft/api";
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

/** A finished draft's two lineups, while voting is open to anyone with the link. */
export function resultsResponse(overrides: Partial<ResultsResponse> = {}): ResultsResponse {
  return {
    code: "K7MPQ2",
    status: "voting",
    votingAudience: "link",
    genres: [],
    decades: [],
    budget: 30,
    anonymous: false,
    naming: false,
    players: [
      {
        playerId: "a",
        displayName: "Ana",
        color: null,
        lineupName: null,
        spent: 20,
        remaining: 10,
        lineup: [
          { artistId: "radiohead", name: "Radiohead", tier: 1, price: 12 },
          { artistId: "bjork", name: "Björk", tier: 2, price: 8 },
        ],
      },
      {
        playerId: "b",
        displayName: "Ben",
        color: null,
        lineupName: null,
        spent: 9,
        remaining: 21,
        lineup: [{ artistId: "blur", name: "Blur", tier: 1, price: 9 }],
      },
    ],
    ...overrides,
  };
}
