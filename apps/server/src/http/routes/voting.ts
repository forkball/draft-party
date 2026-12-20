import {
  NameLineupRequestSchema,
  RoomCodeSchema,
  SubmitBallotRequestSchema,
  UpdateVotingRequestSchema,
  type Ballot,
  type BallotResponse,
  type FinishedRoomSummary,
  type NameLineupResponse,
  type ResultsResponse,
  type VotesResponse,
  type VotingView,
} from "@draft/api";
import type { FastifyInstance } from "fastify";
import { requirePlayer } from "../auth.ts";
import { sendError } from "../errors.ts";
import type { RouteDeps } from "../route-deps.ts";
import { parse } from "../validate.ts";

interface CodeParams {
  code: string;
}

/** Everything after the draft: the lineups and their names, ballots, the tallies, and the owner's voting controls. */
export async function votingRoutes(
  app: FastifyInstance,
  { services, auth, optionalAuth, rateLimit }: RouteDeps,
) {
  const { voting, results } = services;

  // Polled every 15 seconds at most (4 a minute a tab); the per-IP limit leaves room for a crowd.
  const readLimit = rateLimit.perIp(240, "1 minute");
  // The owner's controls and naming a lineup: a few taps, and a table of friends shares an IP.
  const controlLimit = rateLimit.all(
    rateLimit.perIp(120, "1 minute"),
    rateLimit.perPlayer(30, "1 minute"),
  );

  /** The room code from the URL, normalized. Unknown formats are just rooms that don't exist. */
  function codeFrom(params: CodeParams): string | null {
    const result = RoomCodeSchema.safeParse(params.code);
    return result.success ? result.data : null;
  }

  app.get<{ Reply: FinishedRoomSummary[] }>(
    "/api/me/results",
    { preHandler: auth, config: { rateLimit: readLimit } },
    async (request) => voting.listFinishedRoomsForPlayer(requirePlayer(request)),
  );

  app.get<{ Params: CodeParams; Reply: ResultsResponse }>(
    "/api/rooms/:code/results",
    { preHandler: optionalAuth, config: { rateLimit: readLimit } },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const result = await results.getResults(code, request.playerId);
      return result.ok ? result.value : sendError(reply, result.error);
    },
  );

  app.patch<{ Params: CodeParams; Reply: NameLineupResponse }>(
    "/api/rooms/:code/lineups/me",
    { preHandler: [auth, controlLimit] },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const body = parse(NameLineupRequestSchema, request.body);
      const result = await results.nameLineup(code, requirePlayer(request), body.lineupName);
      return result.ok ? result.value : sendError(reply, result.error);
    },
  );

  app.get<{ Params: CodeParams; Reply: BallotResponse }>(
    "/api/rooms/:code/ballot",
    { preHandler: optionalAuth, config: { rateLimit: readLimit } },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const result = await voting.getBallot(code, request.playerId, request.signedOutOf);
      return result.ok ? result.value : sendError(reply, result.error);
    },
  );

  // Outside voters only need a guest token, so ballots are limited per IP too.
  app.post<{ Params: CodeParams; Reply: Ballot }>(
    "/api/rooms/:code/ballot",
    {
      preHandler: [
        auth,
        rateLimit.all(rateLimit.perIp(20, "1 minute"), rateLimit.perPlayer(5, "1 minute")),
      ],
    },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const body = parse(SubmitBallotRequestSchema, request.body);
      const result = await voting.submitBallot(
        code,
        requirePlayer(request),
        body.ranking,
        request.signedOutOf,
      );
      return result.ok ? reply.code(201).send(result.value) : sendError(reply, result.error);
    },
  );

  app.post<{ Params: CodeParams }>(
    "/api/rooms/:code/abstention",
    { preHandler: [auth, controlLimit] },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const result = await voting.abstain(code, requirePlayer(request));
      return result.ok ? reply.code(204).send() : sendError(reply, result.error);
    },
  );

  app.get<{ Params: CodeParams; Reply: VotesResponse }>(
    "/api/rooms/:code/votes",
    { preHandler: optionalAuth, config: { rateLimit: readLimit } },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const result = await voting.getVotes(code, request.playerId);
      return result.ok ? result.value : sendError(reply, result.error);
    },
  );

  app.patch<{ Params: CodeParams; Reply: VotingView }>(
    "/api/rooms/:code/voting",
    { preHandler: [auth, controlLimit] },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const body = parse(UpdateVotingRequestSchema, request.body);
      const result = await voting.updateVoting(code, requirePlayer(request), body);
      return result.ok ? result.value : sendError(reply, result.error);
    },
  );

  app.post<{ Params: CodeParams; Reply: VotingView }>(
    "/api/rooms/:code/voting/close",
    { preHandler: [auth, controlLimit] },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendError(reply, "room_not_found");
      const result = await voting.closeVoting(code, requirePlayer(request));
      return result.ok ? result.value : sendError(reply, result.error);
    },
  );
}
