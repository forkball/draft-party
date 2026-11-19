import {
  CreateRoomRequestSchema,
  JoinRoomRequestSchema,
  RoomCodeSchema,
  SetReadyRequestSchema,
  UpdateRoomSettingsRequestSchema,
  type RoomSummary,
  type RoomView,
} from "@draft/api";
import type { FastifyInstance, FastifyReply } from "fastify";
import { deleteRoom } from "../../live/registry.ts";
import { ROOM_ERROR_MESSAGES, type RoomError } from "../../rooms/errors.ts";
import { requirePlayer } from "../auth.ts";
import { sendError } from "../errors.ts";
import type { RouteDeps } from "../route-deps.ts";
import { parse } from "../validate.ts";

function sendRoomError(reply: FastifyReply, error: RoomError) {
  return sendError(reply, error, ROOM_ERROR_MESSAGES[error]);
}

interface CodeParams {
  code: string;
}

/**
 * Everything before the draft starts: creating rooms, looking them up, joining
 * and leaving the lobby, saying you're ready, and the owner changing settings. Deleting a room also
 * works during the draft, and cancels it.
 */
export async function roomRoutes(
  app: FastifyInstance,
  { services, auth, optionalAuth, rateLimit }: RouteDeps,
) {
  const { rooms, liveRooms } = services;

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
      if (!body.ok) return sendError(reply, "validation_failed", body.message);
      const { displayName, settings } = body.data;
      const result = await rooms.createRoom(requirePlayer(request), displayName, settings);
      return result.ok ? reply.code(201).send(result.value) : sendRoomError(reply, result.error);
    },
  );

  app.get<{ Params: CodeParams }>(
    "/api/rooms/:code",
    { preHandler: optionalAuth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendRoomError(reply, "room_not_found");
      const result = await rooms.getRoom(code, request.playerId ?? undefined);
      return result.ok ? result.value : sendRoomError(reply, result.error);
    },
  );

  app.get<{ Reply: RoomSummary[] }>("/api/me/rooms", { preHandler: auth }, async (request) =>
    rooms.listRoomsForPlayer(requirePlayer(request)),
  );

  app.get<{ Reply: RoomSummary[] }>(
    "/api/lobbies",
    { config: { rateLimit: rateLimit.perIp(60, "1 minute") } },
    async () => rooms.listOpenLobbies(),
  );

  app.post<{ Params: CodeParams }>(
    "/api/rooms/:code/players",
    { preHandler: auth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendRoomError(reply, "room_not_found");
      const body = parse(JoinRoomRequestSchema, request.body);
      if (!body.ok) return sendError(reply, "validation_failed", body.message);
      const result = await rooms.joinRoom(code, requirePlayer(request), body.data.displayName);
      return result.ok ? result.value : sendRoomError(reply, result.error);
    },
  );

  app.delete<{ Params: CodeParams }>(
    "/api/rooms/:code/players/me",
    { preHandler: auth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendRoomError(reply, "room_not_found");
      const result = await rooms.leaveRoom(code, requirePlayer(request));
      return result.ok ? reply.code(204).send() : sendRoomError(reply, result.error);
    },
  );

  app.patch<{ Params: CodeParams }>(
    "/api/rooms/:code/players/me",
    { preHandler: auth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendRoomError(reply, "room_not_found");
      const body = parse(SetReadyRequestSchema, request.body);
      if (!body.ok) return sendError(reply, "validation_failed", body.message);
      const result = await rooms.setReady(code, requirePlayer(request), body.data.ready);
      return result.ok ? result.value : sendRoomError(reply, result.error);
    },
  );

  app.delete<{ Params: CodeParams }>(
    "/api/rooms/:code",
    { preHandler: auth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendRoomError(reply, "room_not_found");
      const result = await deleteRoom(rooms, liveRooms, code, requirePlayer(request));
      return result.ok ? reply.code(204).send() : sendRoomError(reply, result.error);
    },
  );

  app.patch<{ Params: CodeParams }>(
    "/api/rooms/:code/settings",
    { preHandler: auth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendRoomError(reply, "room_not_found");
      const body = parse(UpdateRoomSettingsRequestSchema, request.body);
      if (!body.ok) return sendError(reply, "validation_failed", body.message);
      const result = await rooms.updateSettings(code, requirePlayer(request), body.data);
      return result.ok ? result.value : sendRoomError(reply, result.error);
    },
  );
}
