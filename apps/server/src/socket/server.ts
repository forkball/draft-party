import {
  RoomJoinPayloadSchema,
  RoomStartPayloadSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SocketErrorCode,
} from "@draft/api";
import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import type { z } from "zod";
import { LiveRoom } from "../live/registry.ts";
import { FIRST_DRAFT_VERSION } from "../rooms/service.ts";
import type { Services } from "../services.ts";
import { Presence } from "./presence.ts";

interface SocketData {
  playerId: string;
  /** The rooms this socket joined with `room:join`, by code. */
  rooms: Set<string>;
}

type RoomSocket = Socket<ClientToServerEvents, ServerToClientEvents, never, SocketData>;
type RoomIo = Server<ClientToServerEvents, ServerToClientEvents, never, SocketData>;

/** The part of the Fastify (pino) logger the room server uses. */
export interface Logger {
  error(details: object, message: string): void;
}

export interface RoomServer {
  io: RoomIo;
  /** Disconnects every socket and stops listening for room changes. The HTTP server stays up. */
  close(): Promise<void>;
}

/** The Socket.IO room that a room's updates are sent to. */
export const channel = (code: string) => `room:${code}`;

type Event = keyof ClientToServerEvents;
type AckOf<E extends Event> = Parameters<Parameters<ClientToServerEvents[E]>[1]>[0];

const failure = (code: SocketErrorCode) => ({ ok: false, code }) as const;

/**
 * The room server: live lobby updates, presence and the draft start, over
 * Socket.IO on the API's HTTP server. Clients authenticate with their guest token,
 * and must be on an allowed origin.
 */
export function createRoomServer(
  httpServer: HttpServer,
  services: Services,
  log: Logger,
): RoomServer {
  const { rooms, liveRooms, roomEvents, clock } = services;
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
    next();
  });

  function announcePresence(code: string) {
    io.to(channel(code)).emit("presence", { code, connectedPlayerIds: presence.connected(code) });
  }

  /** Stops sending a room's updates to this socket. */
  function leave(socket: RoomSocket, code: string) {
    if (!socket.data.rooms.delete(code)) return;
    void socket.leave(channel(code));
    if (presence.remove(code, socket.data.playerId)) announcePresence(code);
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
    (socket as unknown as { on(event: string, listener: (...args: unknown[]) => void): void }).on(
      event,
      async (payload, ack) => {
        if (typeof ack !== "function") return;
        const parsed = schema.safeParse(payload);
        if (!parsed.success) return ack(failure("validation_failed"));
        try {
          ack(await handler(parsed.data));
        } catch (error) {
          log.error({ err: error, event, playerId: socket.data.playerId }, "socket event failed");
          ack(failure("internal_error"));
        }
      },
    );
  }

  io.on("connection", (socket) => {
    const { playerId } = socket.data;

    handle(socket, "room:join", RoomJoinPayloadSchema, async ({ code }) => {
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

    handle(socket, "room:start", RoomStartPayloadSchema, async ({ code }) => {
      const result = await rooms.startDraft(code, playerId);
      if (!result.ok) return failure(result.error);
      const { room, state } = result.value;
      const live = new LiveRoom(code, state, FIRST_DRAFT_VERSION);
      liveRooms.set(code, live);

      // Each player's view is their own: the opener's includes their offer field.
      const now = clock();
      for (const target of await io.in(channel(code)).fetchSockets()) {
        target.emit("draft:started", { room, draft: live.snapshot(target.data.playerId, now) });
      }
      return { ok: true };
    });

    // The draft carries on without them: a disconnect only changes presence.
    socket.on("disconnect", () => {
      for (const code of [...socket.data.rooms]) leave(socket, code);
    });
  });

  // Lobby changes go out one room at a time, in the order they happened, so a
  // slow read can't overwrite a newer view with an older one.
  const pending = new Map<string, Promise<void>>();

  async function pushRoomUpdate(code: string) {
    const result = await rooms.getRoom(code);
    if (!result.ok) return;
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
      .then(() => pushRoomUpdate(code))
      .catch((error: unknown) => log.error({ err: error, code }, "room update failed"));
    pending.set(code, next);
    void next.then(() => {
      if (pending.get(code) === next) pending.delete(code);
    });
  };
  roomEvents.on("roomChanged", onRoomChanged);

  return {
    io,
    async close() {
      roomEvents.off("roomChanged", onRoomChanged);
      io.disconnectSockets(true);
      // Ends long-polling clients too. Fastify closes the HTTP server itself.
      io.engine.close();
      await Promise.all(pending.values());
    },
  };
}
