import {
  CreateRoomRequestSchema,
  JoinRoomRequestSchema,
  RoomCodeSchema,
  UpdatePlayerRequestSchema,
  UpdateRoomSettingsRequestSchema,
  type RoomSummary,
  type RoomView,
} from "@draft/api";
import type { FastifyInstance } from "fastify";
import { deleteRoom } from "../../live/registry.ts";
import { requirePlayer } from "../auth.ts";
import { sendError } from "../errors.ts";
import type { RouteDeps } from "../route-deps.ts";
import { parse } from "../validate.ts";

interface CodeParams {
  code: string;
}

/**
 * Everything before the draft starts: creating rooms, looking them up, joining
 * and leaving the lobby, saying you're ready, picking a color, and the owner changing settings. Deleting a room also
 * works during the draft, and cancels it.
 */
export async function roomRoutes(
  app: FastifyInstance,
  { services, auth, optionalAuth, rateLimit }: RouteDeps,
) {
  const { rooms, liveRooms } = services;

  // A table of friends shares one IP, so the per-IP limits are several times the per-player ones.
  // Joining and leaving are rare. Settings and ready/color are toggled quickly, so they get room.
  const joinLimit = rateLimit.all(
    rateLimit.perIp(60, "1 minute"),
    rateLimit.perPlayer(10, "1 minute"),
  );
  const editLimit = rateLimit.all(
    rateLimit.perIp(240, "1 minute"),
    rateLimit.perPlayer(60, "1 minute"),
  );
  // The room page polls every 3 seconds (20 a minute a tab) until its live connection is up.
  const pollLimit = rateLimit.perIp(600, "1 minute");
  const readLimit = rateLimit.perIp(120, "1 minute");

  /** The room code from the URL, normalized. Unknown formats are just rooms that don't exist. */
  function codeFrom(params: CodeParams): string | null {
    const result = RoomCodeSchema.safeParse(params.code);
    return result.success ? result.data : null;
  }

  app.post<{ Reply: RoomView }>(
    "/api/rooms",
    {
      preHandler: [
        auth,
        rateLimit.all(rateLimit.perIp(20, "1 minute"), rateLimit.perPlayer(5, "1 minute")),
      ],
    },
    async (request, reply) => {
      const body = parse(CreateRoomRequestSchema, request.body);
      const { displayName, settings, color } = body;
      const result = await rooms.createRoom(requirePlayer(request), displayName, settings, color);
      return result.ok ? reply.code(201).send(result.value) : sendError(reply, result.error);
    },
  );

  app.get<{ Params: CodeParams }>(
    "/api/rooms/:code",
    { preHandler: optionalAuth, config: { rateLimit: pollLimit } },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const result = await rooms.getRoom(code, request.playerId ?? undefined);
      return result.ok ? result.value : sendError(reply, result.error);
    },
  );

  app.get<{ Reply: RoomSummary[] }>(
    "/api/me/rooms",
    { preHandler: auth, config: { rateLimit: readLimit } },
    async (request) => rooms.listRoomsForPlayer(requirePlayer(request)),
  );

  app.get<{ Reply: RoomSummary[] }>(
    "/api/lobbies",
    { config: { rateLimit: rateLimit.perIp(60, "1 minute") } },
    async () => rooms.listOpenLobbies(),
  );

  app.post<{ Params: CodeParams }>(
    "/api/rooms/:code/players",
    { preHandler: [auth, joinLimit] },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const body = parse(JoinRoomRequestSchema, request.body);
      const { displayName, color } = body;
      const result = await rooms.joinRoom(code, requirePlayer(request), displayName, color);
      return result.ok ? result.value : sendError(reply, result.error);
    },
  );

  app.delete<{ Params: CodeParams }>(
    "/api/rooms/:code/players/me",
    { preHandler: [auth, joinLimit] },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const result = await rooms.leaveRoom(code, requirePlayer(request));
      return result.ok ? reply.code(204).send() : sendError(reply, result.error);
    },
  );

  app.patch<{ Params: CodeParams }>(
    "/api/rooms/:code/players/me",
    { preHandler: [auth, editLimit] },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const body = parse(UpdatePlayerRequestSchema, request.body);
      const result = await rooms.updatePlayer(code, requirePlayer(request), body);
      return result.ok ? result.value : sendError(reply, result.error);
    },
  );

  app.delete<{ Params: CodeParams }>(
    "/api/rooms/:code",
    { preHandler: [auth, joinLimit] },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const result = await deleteRoom(rooms, liveRooms, code, requirePlayer(request));
      return result.ok ? reply.code(204).send() : sendError(reply, result.error);
    },
  );

  app.patch<{ Params: CodeParams }>(
    "/api/rooms/:code/settings",
    { preHandler: [auth, editLimit] },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const body = parse(UpdateRoomSettingsRequestSchema, request.body);
      const result = await rooms.updateSettings(code, requirePlayer(request), body);
      return result.ok ? result.value : sendError(reply, result.error);
    },
  );
}
