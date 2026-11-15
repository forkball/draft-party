import { DEFAULT_ROOM_SETTINGS, type RoomView } from "@draft/api";
import { ApiError, type ApiErrorCode } from "#lib/api-client.ts";

export function roomView(overrides: Partial<RoomView> = {}): RoomView {
  return {
    code: "K7MPQ2",
    status: "lobby",
    settings: { ...DEFAULT_ROOM_SETTINGS },
    players: [
      { playerId: "p1", displayName: "Ana", isOwner: true },
      { playerId: "p2", displayName: "Ben", isOwner: false },
    ],
    maxPlayers: 4,
    createdAt: "2026-11-15T12:00:00.000Z",
    you: { joined: true, isOwner: true },
    ...overrides,
  };
}

export const apiError = (status: number, code: ApiErrorCode) => new ApiError(status, code, "raw");
