import {
  DEFAULT_ROOM_SETTINGS,
  MIN_PLAYERS,
  filterArtist,
  PLAYER_COLORS,
  RoomSettingsSchema,
  type PlayerColor,
  type RoomPlayer,
  type RoomSettings,
  type RoomSettingsPatch,
  type UpdatePlayerRequest,
  type RoomStatus,
  type RoomSummary,
  type RoomView,
} from "@draft/api";
import type { CatalogSource } from "@draft/catalog";
import {
  anonymize,
  hidesNames,
  isDeepEnough,
  LOT_BREAK_MS,
  poolFor,
  tierById,
  startDraft,
  type DraftOptions,
  type DraftState,
} from "@draft/game";
import { randomInt } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { PoolClient } from "pg";
import { toJson } from "../db/json.ts";
import type { Pool } from "../db/pool.ts";
import {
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
  updateRoomPlayer,
} from "../db/queries/players.queries.ts";
import {
  findRoomByCode,
  deleteRoom,
  findOpenRoomOf,
  insertRoom,
  listOpenLobbies,
  listRoomsForPlayer,
  lockOwner,
  updateRoomSettings,
} from "../db/queries/rooms.queries.ts";
import { playerOf, readSettings, withLockedRoom, type RoomRow } from "../db/rooms.ts";
import { isUniqueViolation, unlessDuplicate, withTransaction } from "../db/transaction.ts";
import { fail, ok, type Result } from "../shared/result.ts";
import { roomStatus } from "../db/voting-window.ts";
import { generateRoomCode } from "./codes.ts";
import type { RoomError, StartDraftError } from "./errors.ts";
import type { RoomEvents } from "../shared/room-events.ts";

/** How many rooms the home page lists in each section. */
export const ROOM_LIST_LIMIT = 20;

/** How many times creating a room picks a new code after a collision. */
const CODE_ATTEMPTS = 5;

/** The version of a draft's first saved state and first event. */
export const FIRST_DRAFT_VERSION = 1;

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
   * Whether the room's genres and decades hold enough artists for its player limit. The whole
   * catalog always does (admins can't shrink it below that), so only a filter is checked. The
   * catalog can still shrink after this, so starting the draft checks again.
   */
  async function fillsRoom(settings: RoomSettings): Promise<boolean> {
    if (settings.genres.length === 0 && settings.decades.length === 0) return true;
    const pool = poolFor(await catalog.getArtists(), settings, filterArtist);
    return isDeepEnough(pool, settings.maxPlayers);
  }

  async function view(
    client: Pool | PoolClient,
    room: RoomRow,
    viewerPlayerId?: string,
    /** The view goes to the room's players only, so it can name everyone. */
    forPlayers = false,
  ): Promise<RoomView> {
    const rows = await listPlayers.run({ room_id: room.id }, client);
    const players: RoomPlayer[] = rows.map((row) => ({
      ...playerOf(row),
      isOwner: row.player_id === room.owner_player_id,
      ready: row.ready || row.player_id === room.owner_player_id,
    }));
    const settings = readSettings(room.settings);
    const status = roomStatus(room, clock());
    const joined = players.some((player) => player.playerId === viewerPlayerId);
    const anonymous = hidesNames({
      votingOpen: status === "voting",
      isPlayer: joined || forPlayers,
    });
    return {
      code: room.code,
      status,
      settings,
      players: anonymous
        ? anonymize(room.id, players).map((player) => ({ ...player, isOwner: false }))
        : players,
      maxPlayers: settings.maxPlayers,
      createdAt: room.created_at.toISOString(),
      ...(viewerPlayerId !== undefined && {
        you: {
          playerId: viewerPlayerId,
          joined,
          isOwner: room.owner_player_id === viewerPlayerId,
        },
      }),
    };
  }

  return {
    /**
     * Creates a room. The creator becomes its owner and first player, or, without a
     * `displayName`, hosts it from its shared display and takes no seat, so the display is
     * on. A player is in one open room at a time, as owner or guest: in the lobby or drafting.
     */
    async createRoom(
      playerId: string,
      displayName: string | undefined,
      settings: RoomSettingsPatch = {},
      color: PlayerColor = PLAYER_COLORS[0],
    ): Promise<Result<RoomView, "already_in_room" | "too_few_artists">> {
      const fullSettings = RoomSettingsSchema.parse({
        ...DEFAULT_ROOM_SETTINGS,
        ...settings,
        ...(displayName === undefined && { display: true }),
      });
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
            if (displayName !== undefined) {
              await insertPlayer.run(
                { room_id: room!.id, player_id: playerId, display_name: displayName, color },
                client,
              );
            }
            // A new room has no vote yet.
            return ok(
              await view(
                client,
                {
                  ...room!,
                  draft_completed_at: null,
                  voting_opens_at: null,
                  voting_closes_at: null,
                  voting_ended_at: null,
                  ballot_format: null,
                },
                playerId,
              ),
            );
          });
        } catch (error) {
          // Another room already has this code: pick another.
          if (attempt < CODE_ATTEMPTS && isUniqueViolation(error, "rooms_code_key")) continue;
          throw error;
        }
      }
    },

    /**
     * The room with this code, and whether the viewer (if any) is in it. While
     * voting is open, someone who isn't a player gets the players' names hidden,
     * unless `forPlayers` says the view only goes to the room's players.
     */
    async getRoom(
      code: string,
      viewerPlayerId?: string,
      { forPlayers = false }: { forPlayers?: boolean } = {},
    ): Promise<Result<RoomView, RoomError>> {
      const [room] = await findRoomByCode.run({ code }, db);
      if (!room) return fail("room_not_found");
      return ok(await view(db, room, viewerPlayerId, forPlayers));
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
      return rows.map((row) => roomSummary(row, playerId));
    },

    /** Public rooms in the lobby with a free seat, newest first. */
    async listOpenLobbies(): Promise<RoomSummary[]> {
      const rows = await listOpenLobbies.run(
        { default_max_players: DEFAULT_ROOM_SETTINGS.maxPlayers, limit: ROOM_LIST_LIMIT },
        db,
      );
      return rows.map((row) => roomSummary(row));
    },

    /**
     * Adds a player to a room's lobby. Idempotent: a player who's already in gets
     * the room back unchanged, even if the draft has started. They get the color they
     * ask for, or the first free one when someone has it.
     */
    async joinRoom(
      code: string,
      playerId: string,
      displayName: string,
      color?: PlayerColor,
    ): Promise<Result<RoomView, RoomError>> {
      const result = await withLockedRoom(db, code, async (client, room) => {
        const players = await listPlayers.run({ room_id: room.id }, client);
        if (players.some((player) => player.player_id === playerId)) {
          return ok({ room: await view(client, room, playerId), changed: false });
        }
        if (room.status !== "lobby") return fail("room_locked");
        // The room's row is locked, so nobody else can take a seat between this count and the insert.
        if (players.length >= readSettings(room.settings).maxPlayers) return fail("room_full");

        const inserted = await unlessDuplicate(client, "room_players_display_name_key", () =>
          insertPlayer.run(
            {
              room_id: room.id,
              player_id: playerId,
              display_name: displayName,
              color: freeColor(players, color),
            },
            client,
          ),
        );
        if (!inserted.ok) return fail("name_taken");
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
    async leaveRoom(code: string, playerId: string): Promise<Result<void, RoomError>> {
      const result = await withLockedRoom(db, code, async (client, room) => {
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
    async deleteRoom(code: string, playerId: string): Promise<Result<void, RoomError>> {
      const result = await withLockedRoom(db, code, async (client, room) => {
        if (room.owner_player_id !== playerId) return fail("not_owner");
        if (room.status !== "lobby" && room.status !== "drafting") return fail("draft_finished");
        await deleteRoom.run({ id: room.id }, client);
        return ok(undefined);
      });
      if (result.ok) events.emit("roomChanged", code);
      return result;
    },

    /**
     * Says a player is ready for the draft to start, or takes it back, and changes
     * their color. Only in the lobby: colors are fixed once the draft starts. The owner
     * is always ready, so for them `ready` changes nothing. A color change keeps
     * everyone's ready, as it doesn't change the game.
     */
    async updatePlayer(
      code: string,
      playerId: string,
      { ready, color }: UpdatePlayerRequest,
    ): Promise<Result<RoomView, RoomError>> {
      const result = await withLockedRoom(db, code, async (client, room) => {
        if (room.status !== "lobby") return fail("room_locked");
        const updated = await unlessDuplicate(client, "room_players_color_key", () =>
          updateRoomPlayer.run({ room_id: room.id, player_id: playerId, ready, color }, client),
        );
        if (!updated.ok) return fail("color_taken");
        if (updated.value.length === 0) return fail("not_a_player");
        return ok(await view(client, room, playerId));
      });
      if (result.ok) events.emit("roomChanged", code);
      return result;
    },

    /**
     * Changes some of a room's settings. Owner only, and only in the lobby. The
     * player limit can't go below how many players are already in, and an owner hosting
     * from the shared display can't turn it off. A change clears everyone's ready.
     */
    async updateSettings(
      code: string,
      playerId: string,
      patch: RoomSettingsPatch,
    ): Promise<Result<RoomView, RoomError>> {
      const result = await withLockedRoom(db, code, async (client, room) => {
        if (room.owner_player_id !== playerId) return fail("not_owner");
        if (room.status !== "lobby") return fail("room_locked");
        const settings = RoomSettingsSchema.parse({ ...readSettings(room.settings), ...patch });
        // The room's row is locked, so nobody can join between this count and the update.
        const players = await listPlayers.run({ room_id: room.id }, client);
        if (players.length > settings.maxPlayers) return fail("too_many_players");
        if (!settings.display && !players.some((p) => p.player_id === room.owner_player_id)) {
          return fail("display_required");
        }
        // Only when the change could make it too small, so an unrelated change still saves
        // after the catalog shrank.
        const affectsPool =
          patch.genres !== undefined ||
          patch.decades !== undefined ||
          patch.maxPlayers !== undefined;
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
        db,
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
          const pool = poolFor(await catalog.getArtists(), settings, filterArtist);
          const now = clock();
          const options: DraftOptions = {
            players: players.map((p) => ({ id: p.player_id, name: p.display_name })),
            pool,
            settings: {
              budget: settings.budget,
              openTimeoutMs: settings.openTimeoutSec * 1000,
              bidTimeoutMs: settings.bidTimeoutSec * 1000,
              skipsPerPlayer: settings.skipsPerPlayer,
              lotBreakMs,
              tierOrder: settings.tierOrder,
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

          const tierOf = tierById(pool);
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

/** `wanted` if nobody in the room has it, or else the first color nobody has. */
function freeColor(players: readonly { color: string }[], wanted?: PlayerColor): PlayerColor {
  const taken = new Set(players.map((player) => player.color));
  if (wanted !== undefined && !taken.has(wanted)) return wanted;
  // A room never has more players than colors, so one is always free.
  return PLAYER_COLORS.find((color) => !taken.has(color))!;
}

/**
 * A room as a list shows it. With `playerId`, it also says whether that player
 * owns the room, and whether they host it from its shared display.
 */
function roomSummary(
  row: {
    code: string;
    status: string;
    player_count: number;
    settings: unknown;
    owner_player_id?: string;
    seated?: boolean;
  },
  playerId?: string,
): RoomSummary {
  const summary: RoomSummary = {
    code: row.code,
    status: row.status as RoomStatus,
    players: row.player_count,
    maxPlayers: readSettings(row.settings).maxPlayers,
  };
  if (playerId !== undefined) {
    summary.isOwner = row.owner_player_id === playerId;
    if (row.seated === false) summary.hosting = true;
  }
  return summary;
}

export type RoomService = ReturnType<typeof createRoomService>;
