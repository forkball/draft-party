import {
  CreateRoomRequestSchema,
  JoinRoomRequestSchema,
  RoomCodeSchema,
  UpdateRoomSettingsRequestSchema,
  type RoomSummary,
  type RoomView,
} from "@draft/api";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { AppContext } from "../context.ts";
import { sendError } from "../http/errors.ts";
import { parse } from "../http/validate.ts";
import type { RoomError } from "../rooms/service.ts";

const MESSAGES: Record<RoomError, string> = {
  room_not_found: "There's no room with that code",
  room_locked: "The draft has started, so the lobby is closed",
  room_full: "The room is full",
  name_taken: "Someone in the room already has that name",
  not_owner: "Only the room owner can do that",
  owner_cannot_leave: "The room owner can't leave the room",
};

function sendRoomError(reply: FastifyReply, error: RoomError) {
  return sendError(reply, error, MESSAGES[error]);
}

interface CodeParams {
  code: string;
}

/**
 * Everything before the draft starts: creating rooms, looking them up, joining
 * and leaving the lobby, and the owner changing settings.
 */
export async function roomRoutes(app: FastifyInstance, ctx: AppContext) {
  const { rooms, auth, optionalAuth, rateLimit } = ctx;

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
        rateLimit.all(rateLimit.perIp(20, "1 minute"), rateLimit.perGuest(5, "1 minute")),
      ],
    },
    async (request, reply) => {
      const body = parse(CreateRoomRequestSchema, request.body);
      if (!body.ok) return sendError(reply, "validation_failed", body.message);
      const { displayName, settings } = body.data;
      const room = await rooms.createRoom(request.guest!.guestId, displayName, settings);
      return reply.code(201).send(room);
    },
  );

  app.get<{ Params: CodeParams }>(
    "/api/rooms/:code",
    { preHandler: optionalAuth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendRoomError(reply, "room_not_found");
      const result = await rooms.getRoom(code, request.guest?.guestId);
      return result.ok ? result.value : sendRoomError(reply, result.error);
    },
  );

  app.get<{ Reply: RoomSummary[] }>("/api/me/rooms", { preHandler: auth }, async (request) =>
    rooms.listRoomsForGuest(request.guest!.guestId),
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
      const result = await rooms.joinRoom(code, request.guest!.guestId, body.data.displayName);
      return result.ok ? result.value : sendRoomError(reply, result.error);
    },
  );

  app.delete<{ Params: CodeParams }>(
    "/api/rooms/:code/players/me",
    { preHandler: auth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendRoomError(reply, "room_not_found");
      const result = await rooms.leaveRoom(code, request.guest!.guestId);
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
      const result = await rooms.updateSettings(code, request.guest!.guestId, body.data);
      return result.ok ? result.value : sendRoomError(reply, result.error);
    },
  );
}
