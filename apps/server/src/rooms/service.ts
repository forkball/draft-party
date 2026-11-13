import {
  DEFAULT_ROOM_SETTINGS,
  MAX_PLAYERS,
  RoomSettingsSchema,
  type ErrorCode,
  type RoomPlayer,
  type RoomSettings,
  type RoomSettingsPatch,
  type RoomStatus,
  type RoomSummary,
  type RoomView,
} from "@draft/api";
import type { PoolClient } from "pg";
import type { Pool } from "../db/pool.ts";
import { deletePlayer, insertPlayer, listPlayers } from "../db/queries/players.queries.ts";
import {
  findRoomByCode,
  insertRoom,
  listOpenLobbies,
  listRoomsForPlayer,
  lockRoomByCode,
  updateRoomSettings,
} from "../db/queries/rooms.queries.ts";
import { isUniqueViolation, withTransaction } from "../db/transaction.ts";
import { generateRoomCode } from "./codes.ts";
import type { RoomEvents } from "./events.ts";

/** How many rooms the home page lists in each section. */
export const ROOM_LIST_LIMIT = 20;

/** How many times creating a room picks a new code after a collision. */
const CODE_ATTEMPTS = 5;

/** A lobby rule that was broken. The routes turn these into error responses. */
export type RoomError = Extract<
  ErrorCode,
  "room_not_found" | "room_locked" | "room_full" | "name_taken" | "not_owner" | "owner_cannot_leave"
>;

export type Result<T> = { ok: true; value: T } | { ok: false; error: RoomError };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: RoomError): Result<never> => ({ ok: false, error });

interface RoomRow {
  id: string;
  code: string;
  owner_player_id: string;
  status: string;
  settings: unknown;
  created_at: Date;
}

/**
 * Settings as stored, with defaults for any that are missing, so rooms created
 * before a setting existed still read correctly.
 */
function readSettings(stored: unknown): RoomSettings {
  const values = typeof stored === "object" && stored !== null ? stored : {};
  return RoomSettingsSchema.parse({ ...DEFAULT_ROOM_SETTINGS, ...values });
}

export interface RoomServiceOptions {
  db: Pool;
  events: RoomEvents;
  /** Picks room codes. Tests replace it to force a collision. */
  generateCode?: () => string;
}

/**
 * The lobby rules: creating rooms, joining and leaving them, and changing their
 * settings. Each method returns a Result instead of throwing for a broken rule.
 * Unexpected failures (the database is down) still throw.
 */
export function createRoomService({
  db,
  events,
  generateCode = generateRoomCode,
}: RoomServiceOptions) {
  async function view(
    client: Pool | PoolClient,
    room: RoomRow,
    viewerPlayerId?: string,
  ): Promise<RoomView> {
    const rows = await listPlayers.run({ room_id: room.id }, client);
    const players: RoomPlayer[] = rows.map((row) => ({
      playerId: row.player_id,
      displayName: row.display_name,
      isOwner: row.player_id === room.owner_player_id,
    }));
    return {
      code: room.code,
      status: room.status as RoomStatus,
      settings: readSettings(room.settings),
      players,
      maxPlayers: MAX_PLAYERS,
      createdAt: room.created_at.toISOString(),
      ...(viewerPlayerId !== undefined && {
        you: {
          joined: players.some((player) => player.playerId === viewerPlayerId),
          isOwner: room.owner_player_id === viewerPlayerId,
        },
      }),
    };
  }

  /** Runs `fn` with the room's row locked, or fails with room_not_found. */
  async function withLockedRoom<T>(
    code: string,
    fn: (client: PoolClient, room: RoomRow) => Promise<Result<T>>,
  ): Promise<Result<T>> {
    return withTransaction(db, async (client) => {
      const [room] = await lockRoomByCode.run({ code }, client);
      if (!room) return fail("room_not_found");
      return fn(client, room);
    });
  }

  return {
    /** Creates a room. The creator becomes its owner and first player. */
    async createRoom(
      playerId: string,
      displayName: string,
      settings: RoomSettingsPatch = {},
    ): Promise<RoomView> {
      const fullSettings = RoomSettingsSchema.parse({ ...DEFAULT_ROOM_SETTINGS, ...settings });
      for (let attempt = 1; ; attempt++) {
        try {
          return await withTransaction(db, async (client) => {
            const [room] = await insertRoom.run(
              { code: generateCode(), owner_player_id: playerId, settings: fullSettings },
              client,
            );
            await insertPlayer.run(
              { room_id: room!.id, player_id: playerId, display_name: displayName },
              client,
            );
            return view(client, room!, playerId);
          });
        } catch (error) {
          // Another room already has this code: pick another.
          if (attempt < CODE_ATTEMPTS && isUniqueViolation(error, "rooms_code_key")) continue;
          throw error;
        }
      }
    },

    /** The room with this code, and whether the viewer (if any) is in it. */
    async getRoom(code: string, viewerPlayerId?: string): Promise<Result<RoomView>> {
      const [room] = await findRoomByCode.run({ code }, db);
      if (!room) return fail("room_not_found");
      return ok(await view(db, room, viewerPlayerId));
    },

    /** The rooms a player is in, most recently joined first. */
    async listRoomsForPlayer(playerId: string): Promise<RoomSummary[]> {
      const rows = await listRoomsForPlayer.run(
        { player_id: playerId, limit: ROOM_LIST_LIMIT },
        db,
      );
      return rows.map((row) => ({
        code: row.code,
        status: row.status as RoomStatus,
        players: row.player_count,
        maxPlayers: MAX_PLAYERS,
        isOwner: row.owner_player_id === playerId,
      }));
    },

    /** Public rooms in the lobby with a free seat, newest first. */
    async listOpenLobbies(): Promise<RoomSummary[]> {
      const rows = await listOpenLobbies.run(
        { max_players: MAX_PLAYERS, limit: ROOM_LIST_LIMIT },
        db,
      );
      return rows.map((row) => ({
        code: row.code,
        status: row.status as RoomStatus,
        players: row.player_count,
        maxPlayers: MAX_PLAYERS,
      }));
    },

    /**
     * Adds a player to a room's lobby. Idempotent: a player who's already in gets
     * the room back unchanged, even if the draft has started.
     */
    async joinRoom(code: string, playerId: string, displayName: string): Promise<Result<RoomView>> {
      const result = await withLockedRoom(code, async (client, room) => {
        const players = await listPlayers.run({ room_id: room.id }, client);
        if (players.some((player) => player.player_id === playerId)) {
          return ok({ room: await view(client, room, playerId), changed: false });
        }
        if (room.status !== "lobby") return fail("room_locked");
        // The room's row is locked, so nobody else can take a seat between this count and the insert.
        if (players.length >= MAX_PLAYERS) return fail("room_full");

        // A failed insert aborts the transaction; the savepoint lets it end cleanly.
        await client.query("savepoint before_insert");
        try {
          await insertPlayer.run(
            { room_id: room.id, player_id: playerId, display_name: displayName },
            client,
          );
        } catch (error) {
          if (!isUniqueViolation(error, "room_players_display_name_key")) throw error;
          await client.query("rollback to savepoint before_insert");
          return fail("name_taken");
        }
        return ok({ room: await view(client, room, playerId), changed: true });
      });
      if (!result.ok) return result;
      if (result.value.changed) events.emit("roomChanged", code);
      return ok(result.value.room);
    },

    /**
     * Removes a player from a room's lobby. Leaving a room you're not in does
     * nothing. The owner can't leave: handing the room over isn't supported yet.
     */
    async leaveRoom(code: string, playerId: string): Promise<Result<void>> {
      const result = await withLockedRoom(code, async (client, room) => {
        if (room.status !== "lobby") return fail("room_locked");
        if (room.owner_player_id === playerId) return fail("owner_cannot_leave");
        const deleted = await deletePlayer.run({ room_id: room.id, player_id: playerId }, client);
        return ok(deleted.length > 0);
      });
      if (!result.ok) return result;
      if (result.value) events.emit("roomChanged", code);
      return ok(undefined);
    },

    /** Changes some of a room's settings. Owner only, and only in the lobby. */
    async updateSettings(
      code: string,
      playerId: string,
      patch: RoomSettingsPatch,
    ): Promise<Result<RoomView>> {
      const result = await withLockedRoom(code, async (client, room) => {
        if (room.owner_player_id !== playerId) return fail("not_owner");
        if (room.status !== "lobby") return fail("room_locked");
        const settings = RoomSettingsSchema.parse({ ...readSettings(room.settings), ...patch });
        await updateRoomSettings.run({ id: room.id, settings }, client);
        return ok(await view(client, { ...room, settings }, playerId));
      });
      if (result.ok) events.emit("roomChanged", code);
      return result;
    },
  };
}

export type RoomService = ReturnType<typeof createRoomService>;
