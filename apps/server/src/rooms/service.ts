import {
  DEFAULT_ROOM_SETTINGS,
  MIN_PLAYERS,
  RoomSettingsSchema,
  type RoomPlayer,
  type RoomSettings,
  type RoomSettingsPatch,
  type RoomStatus,
  type RoomSummary,
  type RoomView,
} from "@draft/api";
import type { Artist, CatalogSource, Genre } from "@draft/catalog";
import {
  LOT_BREAK_MS,
  POOL_DEPTH_PER_PLAYER,
  splitTiers,
  startDraft,
  type DraftOptions,
  type DraftState,
} from "@draft/game";
import { randomInt } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { PoolClient } from "pg";
import type { Pool } from "../db/pool.ts";
import {
  type Json,
  insertRoomArtists,
  insertRoomEvent,
  insertRoomState,
  markRoomDrafting,
  setDraftPosition,
} from "../db/queries/drafts.queries.ts";
import {
  clearReady,
  deletePlayer,
  insertPlayer,
  listPlayers,
  setPlayerReady,
} from "../db/queries/players.queries.ts";
import {
  findRoomByCode,
  deleteRoom,
  findOpenRoomOf,
  insertRoom,
  listOpenLobbies,
  listRoomsForPlayer,
  lockOwner,
  lockRoomByCode,
  updateRoomSettings,
} from "../db/queries/rooms.queries.ts";
import { isUniqueViolation, withTransaction } from "../db/transaction.ts";
import { roomStatus } from "../voting/window.ts";
import { generateRoomCode } from "./codes.ts";
import type { RoomError, StartDraftError } from "./errors.ts";
import type { RoomEvents } from "./events.ts";

/** How many rooms the home page lists in each section. */
export const ROOM_LIST_LIMIT = 20;

/** How many times creating a room picks a new code after a collision. */
const CODE_ATTEMPTS = 5;

export type Result<T, E extends string = RoomError> =
  { ok: true; value: T } | { ok: false; error: E };

const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
const fail = <E extends string>(error: E): Result<never, E> => ({ ok: false, error });

/** The version of a draft's first saved state and first event. */
export const FIRST_DRAFT_VERSION = 1;

interface RoomRow {
  id: string;
  code: string;
  owner_player_id: string;
  status: string;
  settings: unknown;
  created_at: Date;
  voting_closes_at?: Date | null;
  voting_closed_at?: Date | null;
}

/**
 * Settings as stored, with defaults for any that are missing, so rooms created
 * before a setting existed still read correctly.
 */
export function readSettings(stored: unknown): RoomSettings {
  const values = typeof stored === "object" && stored !== null ? stored : {};
  return RoomSettingsSchema.parse({ ...DEFAULT_ROOM_SETTINGS, ...values });
}

/**
 * The artists a room drafts from: those with any of its genres, or the whole catalog when it
 * has none. Tiers are split within this pool, so a jazz room's headliners are the biggest jazz
 * acts, not whichever jazz acts make the whole catalog's top fifth.
 */
export function poolFor(catalog: readonly Artist[], genres: readonly Genre[]): Artist[] {
  if (genres.length === 0) return [...catalog];
  return catalog.filter((artist) => artist.genres.some((genre) => genres.includes(genre)));
}

/** Whether every tier of `pool` has enough artists for `players` to start a draft. */
function isDeepEnoughFor(pool: readonly Artist[], players: number): boolean {
  return splitTiers(pool).every((tier) => tier.length >= POOL_DEPTH_PER_PLAYER * players);
}

export interface RoomServiceOptions {
  db: Pool;
  events: RoomEvents;
  /** Where a draft's artist pool comes from. */
  catalog: CatalogSource;
  /** Epoch milliseconds. */
  clock: () => number;
  /** The break between lots. Defaults to the game's. */
  lotBreakMs?: number;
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
  catalog,
  clock,
  lotBreakMs = LOT_BREAK_MS,
  generateCode = generateRoomCode,
}: RoomServiceOptions) {
  /**
   * Whether the room's genres hold enough artists for a full room. The whole catalog always
   * does (admins can't shrink it below that), so only a genre filter is checked. The catalog
   * can still shrink after this, so starting the draft checks again.
   */
  async function fillsRoom(settings: RoomSettings): Promise<boolean> {
    if (settings.genres.length === 0) return true;
    const pool = poolFor(await catalog.getArtists(), settings.genres);
    return isDeepEnoughFor(pool, settings.maxPlayers);
  }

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
      ready: row.ready || row.player_id === room.owner_player_id,
    }));
    const settings = readSettings(room.settings);
    return {
      code: room.code,
      status: roomStatus(room, clock()),
      settings,
      players,
      maxPlayers: settings.maxPlayers,
      createdAt: room.created_at.toISOString(),
      ...(viewerPlayerId !== undefined && {
        you: {
          playerId: viewerPlayerId,
          joined: players.some((player) => player.playerId === viewerPlayerId),
          isOwner: room.owner_player_id === viewerPlayerId,
        },
      }),
    };
  }

  /** Runs `fn` with the room's row locked, or fails with room_not_found. */
  async function withLockedRoom<T, E extends string = RoomError>(
    code: string,
    fn: (client: PoolClient, room: RoomRow) => Promise<Result<T, E>>,
  ): Promise<Result<T, E | "room_not_found">> {
    return withTransaction(db, async (client) => {
      const [room] = await lockRoomByCode.run({ code }, client);
      if (!room) return fail("room_not_found");
      return fn(client, room);
    });
  }

  return {
    /**
     * Creates a room. The creator becomes its owner and first player. A player
     * is in one open room at a time, as owner or guest: in the lobby or drafting.
     */
    async createRoom(
      playerId: string,
      displayName: string,
      settings: RoomSettingsPatch = {},
    ): Promise<Result<RoomView, "already_in_room" | "too_few_artists">> {
      const fullSettings = RoomSettingsSchema.parse({ ...DEFAULT_ROOM_SETTINGS, ...settings });
      if (!(await fillsRoom(fullSettings))) return fail("too_few_artists");
      for (let attempt = 1; ; attempt++) {
        try {
          return await withTransaction(db, async (client) => {
            // Without the lock, two creates at once would both find no open room. (Joins don't take it, so a join racing a create can still leave a player in two.)
            await lockOwner.run({ player_id: playerId }, client);
            const [open] = await findOpenRoomOf.run({ player_id: playerId }, client);
            if (open) return fail("already_in_room");
            const [room] = await insertRoom.run(
              { code: generateCode(), owner_player_id: playerId, settings: fullSettings },
              client,
            );
            await insertPlayer.run(
              { room_id: room!.id, player_id: playerId, display_name: displayName },
              client,
            );
            return ok(await view(client, room!, playerId));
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

    /**
     * The active rooms a player is in (not closed), most recently joined first.
     * Finished rooms belong on a profile, not in this list.
     */
    async listRoomsForPlayer(playerId: string): Promise<RoomSummary[]> {
      const rows = await listRoomsForPlayer.run(
        { player_id: playerId, now: new Date(clock()), limit: ROOM_LIST_LIMIT },
        db,
      );
      return rows.map((row) => ({
        code: row.code,
        status: row.status as RoomStatus,
        players: row.player_count,
        maxPlayers: readSettings(row.settings).maxPlayers,
        isOwner: row.owner_player_id === playerId,
      }));
    },

    /** Public rooms in the lobby with a free seat, newest first. */
    async listOpenLobbies(): Promise<RoomSummary[]> {
      const rows = await listOpenLobbies.run(
        { default_max_players: DEFAULT_ROOM_SETTINGS.maxPlayers, limit: ROOM_LIST_LIMIT },
        db,
      );
      return rows.map((row) => ({
        code: row.code,
        status: row.status as RoomStatus,
        players: row.player_count,
        maxPlayers: readSettings(row.settings).maxPlayers,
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
        if (players.length >= readSettings(room.settings).maxPlayers) return fail("room_full");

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

    /**
     * Deletes a room and everything in it, which cancels its draft if it has
     * started. Owner only, and only until the draft finishes: finished ones have
     * lineups and votes. A running draft must stop first, so call this through
     * `deleteRoom` in `live/registry.ts`. Players in the room are told through
     * `roomChanged`, as the room is then gone.
     */
    async deleteRoom(code: string, playerId: string): Promise<Result<void>> {
      const result = await withLockedRoom(code, async (client, room) => {
        if (room.owner_player_id !== playerId) return fail("not_owner");
        if (room.status !== "lobby" && room.status !== "drafting") return fail("draft_finished");
        await deleteRoom.run({ id: room.id }, client);
        return ok(undefined);
      });
      if (result.ok) events.emit("roomChanged", code);
      return result;
    },

    /**
     * Says a player is ready for the draft to start, or takes it back. Only in
     * the lobby. The owner is always ready, so for them it changes nothing.
     */
    async setReady(code: string, playerId: string, ready: boolean): Promise<Result<RoomView>> {
      const result = await withLockedRoom(code, async (client, room) => {
        if (room.status !== "lobby") return fail("room_locked");
        const updated = await setPlayerReady.run(
          { room_id: room.id, player_id: playerId, ready },
          client,
        );
        if (updated.length === 0) return fail("not_a_player");
        return ok(await view(client, room, playerId));
      });
      if (result.ok) events.emit("roomChanged", code);
      return result;
    },

    /**
     * Changes some of a room's settings. Owner only, and only in the lobby. The
     * player limit can't go below how many players are already in.
     * A change clears everyone's ready.
     */
    async updateSettings(
      code: string,
      playerId: string,
      patch: RoomSettingsPatch,
    ): Promise<Result<RoomView>> {
      const result = await withLockedRoom(code, async (client, room) => {
        if (room.owner_player_id !== playerId) return fail("not_owner");
        if (room.status !== "lobby") return fail("room_locked");
        const settings = RoomSettingsSchema.parse({ ...readSettings(room.settings), ...patch });
        // The room's row is locked, so nobody can join between this count and the update.
        const players = await listPlayers.run({ room_id: room.id }, client);
        if (players.length > settings.maxPlayers) return fail("too_many_players");
        // Only when the change could make it too small, so an unrelated change still saves
        // after the catalog shrank.
        const affectsPool = patch.genres !== undefined || patch.maxPlayers !== undefined;
        if (affectsPool && !(await fillsRoom(settings))) return fail("too_few_artists");
        await updateRoomSettings.run({ id: room.id, settings }, client);
        // Players said they were ready for the old settings, not these.
        if (!isDeepStrictEqual(settings, readSettings(room.settings))) {
          await clearReady.run({ room_id: room.id }, client);
        }
        return ok(await view(client, { ...room, settings }, playerId));
      });
      if (result.ok) events.emit("roomChanged", code);
      return result;
    },

    /**
     * Starts the draft: fixes the artist pool and the draft order, and saves the
     * first state and event. Owner only, from the lobby, with at least
     * MIN_PLAYERS, all of them ready. The room's row stays locked until it's saved, so a draft
     * starts once however many times this is called. Doesn't emit `roomChanged`:
     * the room server announces the start itself.
     */
    async startDraft(
      code: string,
      playerId: string,
    ): Promise<Result<{ roomId: string; room: RoomView; state: DraftState }, StartDraftError>> {
      return withLockedRoom<{ roomId: string; room: RoomView; state: DraftState }, StartDraftError>(
        code,
        async (client, room) => {
          if (room.owner_player_id !== playerId) return fail("not_owner");
          if (room.status !== "lobby") return fail("room_locked");
          const players = await listPlayers.run({ room_id: room.id }, client);
          if (players.length < MIN_PLAYERS) return fail("not_enough_players");
          if (players.some((p) => !p.ready && p.player_id !== room.owner_player_id)) {
            return fail("players_not_ready");
          }

          const settings = readSettings(room.settings);
          const pool = poolFor(await catalog.getArtists(), settings.genres);
          const now = clock();
          const options: DraftOptions = {
            players: players.map((p) => ({ id: p.player_id, name: p.display_name })),
            pool,
            settings: {
              budget: settings.budget,
              openTimeoutMs: settings.openTimeoutSec * 1000,
              bidTimeoutMs: settings.bidTimeoutSec * 1000,
              lotBreakMs,
            },
            // A 32-bit seed: the draft order and every pick follow from it.
            seed: randomInt(2 ** 32),
            now,
          };
          const started = startDraft(options);
          if (!started.ok) {
            if (started.reason === "pool_too_small") return fail("pool_too_small");
            // Everything else startDraft checks, the lobby rules already guarantee.
            throw new Error(`startDraft refused room ${code}: ${started.reason}`);
          }
          const { state } = started;

          const tiers = splitTiers(pool);
          const tierOf = new Map(tiers.flatMap((ids, i) => ids.map((id) => [id, i + 1] as const)));
          await insertRoomArtists.run(
            {
              artists: pool.map((artist) => ({
                room_id: room.id,
                artist_id: artist.id,
                name: artist.name,
                popularity: artist.popularity,
                tier: tierOf.get(artist.id)!,
              })),
            },
            client,
          );
          for (const [index, id] of state.order.entries()) {
            await setDraftPosition.run(
              { room_id: room.id, player_id: id, draft_position: index + 1 },
              client,
            );
          }
          await markRoomDrafting.run({ id: room.id, started_at: new Date(now) }, client);
          await insertRoomState.run(
            { room_id: room.id, version: FIRST_DRAFT_VERSION, state: toJson(state) },
            client,
          );
          // With room_artists, enough to replay the draft: startDraft with these
          // options, then every later event's action.
          const { pool: _pool, ...replay } = options;
          await insertRoomEvent.run(
            {
              room_id: room.id,
              version: FIRST_DRAFT_VERSION,
              type: "draftStarted",
              payload: toJson({ options: replay, events: started.events }),
            },
            client,
          );
          return ok({
            roomId: room.id,
            room: await view(client, { ...room, status: "drafting" }),
            state,
          });
        },
      );
    },
  };
}

/** Game values are plain JSON, but interfaces don't say so to PgTyped's `Json` type. */
function toJson(value: object): Json {
  return value as Json;
}

export type RoomService = ReturnType<typeof createRoomService>;
