import {
  DraftActionPayloadSchema,
  DraftPassPayloadSchema,
  RoomDisplayPayloadSchema,
  RoomJoinPayloadSchema,
  RoomStartPayloadSchema,
  VotingWatchPayloadSchema,
  type ClientToServerEvents,
  type DraftUpdatePayload,
  type RoomView,
  type ServerToClientEvents,
  type SocketErrorCode,
} from "@draft/api";
import type { DraftState, GameEvent, PlayerAction } from "@draft/game";
import type { Server as HttpServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { Server, type Socket } from "socket.io";
import type { z } from "zod";
import { drainLiveRooms } from "../live/registry.ts";
import { LiveRoom } from "../live/room.ts";
import { readSnapshot } from "../live/snapshot.ts";
import { loadRunningDrafts } from "../live/store.ts";
import { eventsFor } from "../live/view.ts";
import { FIRST_DRAFT_VERSION } from "../rooms/service.ts";
import type { Services } from "../services.ts";
import type { Logger } from "../shared/logger.ts";
import { Presence } from "./presence.ts";

interface SocketData {
  playerId: string;
  /** The rooms this socket joined with `room:join`, by code. */
  rooms: Set<string>;
  /** The rooms this socket shows as a shared display, with `room:display`, by code. */
  displays: Set<string>;
}

type RoomSocket = Socket<ClientToServerEvents, ServerToClientEvents, never, SocketData>;
type RoomIo = Server<ClientToServerEvents, ServerToClientEvents, never, SocketData>;

export interface RoomServer {
  io: RoomIo;
  /**
   * Picks back up every draft that was running when the server last stopped,
   * before it takes traffic. If the drafts can't be loaded, as while the database
   * is down, it logs that and keeps retrying in the background. Never rejects.
   */
  recover(): Promise<void>;
  /** Whether `recover` has finished. Until then, joins and draft actions fail. */
  readonly recovered: boolean;
  /**
   * Stops the live rooms taking actions and waits for what they queued to be
   * saved, then disconnects every socket and stops listening for room changes.
   * The HTTP server stays up.
   */
  close(): Promise<void>;
}

/**
 * How long shutdown waits for live rooms to save what they've queued. Stays well
 * under the process's own shutdown limit, which also covers closing the HTTP server.
 */
const DRAIN_TIMEOUT_MS = 10_000;

/** How long shutdown lets connections send what they've buffered before closing them. */
const FLUSH_TIMEOUT_MS = 1_000;

/** How long to wait before trying again to load the drafts to recover. */
export const RECOVERY_RETRY_MS = 2_000;

/** The Socket.IO room that a room's updates are sent to. */
const channel = (code: string) => `room:${code}`;

/**
 * The Socket.IO room that a room's `voting:changed` goes to. Apart from the
 * room's own, since anyone with the link can watch the vote, not only players.
 */
const votingChannel = (code: string) => `voting:${code}`;

/**
 * The Socket.IO room of a room's shared displays. Apart from the players', since a display
 * isn't a player: it has no presence, and sees the room as anyone with the code does.
 */
const displayChannel = (code: string) => `display:${code}`;

/** Who a display sees the draft as: nobody in particular, so never an opener's offer field. */
const DISPLAY_VIEWER = "";

type Event = keyof ClientToServerEvents;
type AckOf<E extends Event> = Parameters<Parameters<ClientToServerEvents[E]>[1]>[0];

const failure = (code: SocketErrorCode) => ({ ok: false, code }) as const;

/**
 * The room server: live lobby updates, presence, and the draft, over
 * Socket.IO on the API's HTTP server. Clients authenticate with their guest token,
 * and must be on an allowed origin.
 */
export function createRoomServer(
  httpServer: HttpServer,
  services: Services,
  log: Pick<Logger, "info" | "warn" | "error">,
): RoomServer {
  const { config, rooms, voting, liveRooms, roomEvents, clock, scheduler, draftStore } = services;
  const io: RoomIo = new Server(httpServer, {
    // CORS headers for the long-polling transport. allowRequest is what rejects
    // other origins, for WebSockets too, which CORS doesn't cover.
    cors: { origin: (origin, callback) => callback(null, services.isAllowedOrigin(origin)) },
    allowRequest: (request, callback) =>
      callback(null, services.isAllowedOrigin(request.headers.origin)),
  });
  const presence = new Presence();

  io.use((socket, next) => {
    const token: unknown = socket.handshake.auth.token;
    const identity = typeof token === "string" ? services.tokens.verify(token) : null;
    if (!identity) return next(new Error("unauthorized"));
    socket.data.playerId = identity.playerId;
    socket.data.rooms = new Set();
    socket.data.displays = new Set();
    next();
  });

  /** The sockets in a Socket.IO room, right now: a room's players' by default. */
  function socketsIn(code: string, of = channel): RoomSocket[] {
    const ids = io.of("/").adapter.rooms.get(of(code)) ?? [];
    return [...ids].flatMap((id) => io.of("/").sockets.get(id) ?? []);
  }

  const hasDisplays = (code: string) => !!io.of("/").adapter.rooms.get(displayChannel(code))?.size;

  /** Stops sending a room's updates to this display. */
  function leaveDisplay(socket: RoomSocket, code: string) {
    socket.data.displays.delete(code);
    void socket.leave(displayChannel(code));
  }

  /**
   * Sends a saved change to every socket in the room, each with its own view and
   * events: only the opener's include the offer field. Synchronous, so updates
   * go out in the order they were saved.
   */
  function broadcastUpdate(live: LiveRoom, events: GameEvent[], serverNow: number) {
    const updates = new Map<string, DraftUpdatePayload>();
    for (const target of socketsIn(live.code)) {
      const viewer = target.data.playerId;
      let update = updates.get(viewer);
      if (!update) {
        update = {
          version: live.version,
          view: live.view(viewer),
          events: eventsFor(events, viewer),
          serverNow,
        };
        updates.set(viewer, update);
      }
      target.emit("draft:update", update);
    }
    if (hasDisplays(live.code)) {
      io.to(displayChannel(live.code)).emit("draft:update", {
        version: live.version,
        view: live.view(DISPLAY_VIEWER),
        events: eventsFor(events, DISPLAY_VIEWER),
        serverNow,
      });
    }
  }

  function createLiveRoom(
    code: string,
    roomId: string,
    state: DraftState,
    version = FIRST_DRAFT_VERSION,
  ) {
    return new LiveRoom(code, roomId, state, version, {
      clock,
      scheduler,
      store: draftStore,
      broadcast: broadcastUpdate,
      onComplete: (live) => {
        // The room is voting now: later joins get its room, with no draft.
        if (liveRooms.get(live.code) === live) liveRooms.delete(live.code);
        roomEvents.emit("roomChanged", live.code);
      },
      stopwatch: () => performance.now(),
      slowStepMs: config.slowDraftStepMs,
      log,
    });
  }

  let recovered = false;
  let closing = false;
  let recovering: Promise<void> | undefined;
  let retry: NodeJS.Timeout | undefined;

  /**
   * Loads every drafting room's last saved state and resumes it, so a countdown
   * that ran out while the server was down gets a grace period. A snapshot that
   * can't be read is logged and skipped: the room's owner can still delete it.
   * Throws only if the drafts can't be loaded at all.
   */
  async function recoverDrafts() {
    const drafts = await loadRunningDrafts(services.db);
    const resumed: Promise<unknown>[] = [];
    for (const { code, roomId, version, state } of drafts) {
      if (liveRooms.has(code)) continue;
      let live: LiveRoom;
      try {
        live = createLiveRoom(code, roomId, readSnapshot(state, clock()), version);
      } catch (error) {
        log.error({ err: error, code, version }, "draft recovery skipped a bad snapshot");
        continue;
      }
      liveRooms.set(code, live);
      // A failed save is logged, and retried by the room itself.
      resumed.push(live.resume(config.resumeGraceMs));
    }
    await Promise.all(resumed);
    log.info(
      { rooms: resumed.length, skipped: drafts.length - resumed.length },
      "drafts recovered",
    );
  }

  async function recover() {
    try {
      await recoverDrafts();
      recovered = true;
    } catch (error) {
      log.error({ err: error }, "loading drafts to recover failed, retrying");
      if (closing) return;
      retry = setTimeout(() => {
        retry = undefined;
        recovering = recover();
      }, RECOVERY_RETRY_MS);
      retry.unref();
    }
  }

  function announcePresence(code: string) {
    io.to(channel(code)).emit("presence", { code, connectedPlayerIds: presence.connected(code) });
  }

  /** Stops sending a room's updates to this socket. `quietly` skips telling the others. */
  function leave(socket: RoomSocket, code: string, { quietly = false } = {}) {
    if (!socket.data.rooms.delete(code)) return;
    void socket.leave(channel(code));
    if (presence.remove(code, socket.data.playerId) && !quietly) announcePresence(code);
  }

  /**
   * Validates each payload and always acknowledges, so a client never waits on a
   * bad payload or a failure. Events without an acknowledgement are ignored.
   */
  function handle<E extends Event, S extends z.ZodType>(
    socket: RoomSocket,
    event: E,
    schema: S,
    handler: (payload: z.output<S>) => Promise<AckOf<E>>,
  ) {
    // Socket.IO's typed `on` can't express "any payload": clients can send anything.
    // It ignores the listener's return value, and this one catches everything itself.
    (
      socket as unknown as { on(event: string, listener: (...args: unknown[]) => unknown): void }
    ).on(event, async (payload, ack) => {
      if (typeof ack !== "function") return;
      const parsed = schema.safeParse(payload);
      if (!parsed.success) return ack(failure("validation_failed"));
      try {
        ack(await handler(parsed.data));
      } catch (error) {
        log.error({ err: error, event, playerId: socket.data.playerId }, "socket event failed");
        ack(failure("internal_error"));
      }
    });
  }

  io.on("connection", (socket) => {
    const { playerId } = socket.data;

    handle(socket, "room:join", RoomJoinPayloadSchema, async ({ code }) => {
      // The draft would look lost until it's picked back up.
      if (!recovered) return failure("internal_error");
      const result = await rooms.getRoom(code, playerId);
      // getRoom only fails with room_not_found.
      if (!result.ok) return failure("room_not_found");
      const room = result.value;
      if (!room.you?.joined) return failure("not_a_player");

      // Join before reading the live room, so a draft that starts in between is
      // still announced to this socket.
      await socket.join(channel(code));
      if (!socket.data.rooms.has(code)) {
        socket.data.rooms.add(code);
        if (presence.add(code, playerId)) announcePresence(code);
      }
      const live = liveRooms.get(code);
      return {
        ok: true,
        room,
        draft: live ? live.snapshot(playerId, clock()) : null,
        connectedPlayerIds: presence.connected(code),
      };
    });

    handle(socket, "room:display", RoomDisplayPayloadSchema, async ({ code }) => {
      if (!recovered) return failure("internal_error");
      // As anyone with the code sees it: names stay hidden while voting is open.
      const result = await rooms.getRoom(code);
      if (!result.ok) return failure("room_not_found");
      const room = result.value;
      if (room.status === "drafting" && !room.settings.display) return failure("display_off");

      // Join before reading the live room, as `room:join` does.
      await socket.join(displayChannel(code));
      socket.data.displays.add(code);
      const live = room.status === "drafting" ? liveRooms.get(code) : undefined;
      return {
        ok: true,
        room,
        draft: live ? live.snapshot(DISPLAY_VIEWER, clock()) : null,
        connectedPlayerIds: presence.connected(code),
      };
    });

    handle(socket, "room:start", RoomStartPayloadSchema, async ({ code }) => {
      const result = await rooms.startDraft(code, playerId);
      if (!result.ok) return failure(result.error);
      const { roomId, room, state } = result.value;
      const live = createLiveRoom(code, roomId, state);
      liveRooms.set(code, live);

      // Each player's view is their own: the opener's includes their offer field.
      const now = clock();
      for (const target of socketsIn(code)) {
        target.emit("draft:started", { room, draft: live.snapshot(target.data.playerId, now) });
      }
      startDisplays(code, room, live, now);
      live.start();
      return { ok: true };
    });

    handle(socket, "voting:watch", VotingWatchPayloadSchema, async ({ code }) => {
      // Fails the same way as reading the ballot over HTTP, and only that way.
      const result = await voting.getBallot(code, null);
      if (!result.ok)
        return failure(result.error === "voting_not_open" ? result.error : "room_not_found");
      await socket.join(votingChannel(code));
      return { ok: true };
    });

    /** A draft action, as this socket's player: clients never say who they are. */
    function handleAction(
      event: "draft:setOffer" | "draft:open" | "draft:bid",
      type: PlayerAction["type"],
    ) {
      handle(socket, event, DraftActionPayloadSchema, async ({ code, amount }) => {
        if (!recovered) return failure("internal_error");
        const live = liveRooms.get(code);
        if (!live) return failure("draft_not_running");
        return live.act({ type, playerId, amount });
      });
    }
    handleAction("draft:setOffer", "setOffer");
    handleAction("draft:open", "open");
    handleAction("draft:bid", "bid");

    for (const [event, type] of [
      ["draft:pass", "pass"],
      ["draft:skip", "skip"],
    ] as const) {
      handle(socket, event, DraftPassPayloadSchema, async ({ code }) => {
        if (!recovered) return failure("internal_error");
        const live = liveRooms.get(code);
        if (!live) return failure("draft_not_running");
        return live.act({ type, playerId });
      });
    }

    // The draft carries on without them: a disconnect only changes presence.
    socket.on("disconnect", () => {
      for (const code of [...socket.data.rooms]) leave(socket, code);
      socket.data.displays.clear();
    });
  });

  /**
   * Shows the draft that just started on the room's displays, if it has one. A room that
   * drafts without one tells them so, and sends them nothing more.
   */
  function startDisplays(code: string, room: RoomView, live: LiveRoom, now: number) {
    if (!hasDisplays(code)) return;
    if (room.settings.display) {
      io.to(displayChannel(code)).emit("draft:started", {
        room,
        draft: live.snapshot(DISPLAY_VIEWER, now),
      });
      return;
    }
    io.to(displayChannel(code)).emit("room:updated", { room });
    for (const socket of socketsIn(code, displayChannel)) leaveDisplay(socket, code);
  }

  /** Sends a room's change to its displays, as anyone with the code sees the room. */
  async function pushDisplayUpdate(code: string) {
    if (!hasDisplays(code)) return;
    const result = await rooms.getRoom(code);
    if (!result.ok) {
      io.to(displayChannel(code)).emit("room:deleted", { code });
      for (const socket of socketsIn(code, displayChannel)) leaveDisplay(socket, code);
      return;
    }
    io.to(displayChannel(code)).emit("room:updated", { room: result.value });
  }

  // Lobby changes go out one room at a time, in the order they happened, so a
  // slow read can't overwrite a newer view with an older one.
  const pending = new Map<string, Promise<void>>();

  async function pushRoomUpdate(code: string) {
    // Only the room's players are in its channel.
    const result = await rooms.getRoom(code, undefined, { forPlayers: true });
    if (!result.ok) {
      // getRoom only fails with room_not_found: the owner deleted the room.
      io.to(channel(code)).emit("room:deleted", { code });
      for (const socket of socketsIn(code)) leave(socket, code, { quietly: true });
      return;
    }
    const room = result.value;
    io.to(channel(code)).emit("room:updated", { room });

    // Someone who left the room still gets the update above, then no more.
    const players = new Set(room.players.map((player) => player.playerId));
    for (const socket of io.of("/").sockets.values()) {
      if (socket.data.rooms?.has(code) && !players.has(socket.data.playerId)) leave(socket, code);
    }
  }

  const onRoomChanged = (code: string) => {
    const next = (pending.get(code) ?? Promise.resolve())
      .then(async () => {
        await Promise.all([pushRoomUpdate(code), pushDisplayUpdate(code)]);
      })
      .catch((error: unknown) => log.error({ err: error, code }, "room update failed"));
    pending.set(code, next);
    void next.then(() => {
      if (pending.get(code) === next) pending.delete(code);
    });
  };
  roomEvents.on("roomChanged", onRoomChanged);

  const onVotesChanged = (code: string) => {
    io.to(votingChannel(code)).emit("voting:changed", { code });
  };
  roomEvents.on("votesChanged", onVotesChanged);

  return {
    io,
    recover() {
      recovering ??= recover();
      return recovering;
    },
    get recovered() {
      return recovered;
    },
    async close() {
      closing = true;
      clearTimeout(retry);
      await recovering;
      // Queued actions are saved and broadcast before the sockets go.
      if (!(await drainLiveRooms(liveRooms, DRAIN_TIMEOUT_MS))) {
        log.error({ rooms: [...liveRooms.keys()] }, "live rooms didn't finish saving in time");
      }
      roomEvents.off("roomChanged", onRoomChanged);
      roomEvents.off("votesChanged", onVotesChanged);
      // A connection closes once it has sent what's buffered, like the last
      // acknowledgements. The engine's own close discards that, so it waits.
      const connections = [...new Set([...io.of("/").sockets.values()].map((s) => s.conn))].map(
        (connection) => new Promise((resolve) => connection.once("close", resolve)),
      );
      io.disconnectSockets(true);
      const timeout = new AbortController();
      await Promise.race([
        Promise.all(connections),
        delay(FLUSH_TIMEOUT_MS, undefined, { signal: timeout.signal }).catch(() => {}),
      ]);
      timeout.abort();
      // Ends long-polling clients too. Fastify closes the HTTP server itself.
      io.engine.close();
      await Promise.all(pending.values());
    },
  };
}
