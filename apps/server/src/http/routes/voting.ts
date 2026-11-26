import {
  RoomCodeSchema,
  SubmitBallotRequestSchema,
  UpdateVotingRequestSchema,
  type Ballot,
  type BallotResponse,
  type FinishedRoomSummary,
  type ResultsResponse,
  type VotesResponse,
  type VotingView,
} from "@draft/api";
import type { FastifyInstance, FastifyReply } from "fastify";
import { RESULTS_ERROR_MESSAGES, type ResultsError } from "../../results/errors.ts";
import { VOTING_ERROR_MESSAGES, type VotingError } from "../../voting/errors.ts";
import { requirePlayer } from "../auth.ts";
import { sendError } from "../errors.ts";
import type { RouteDeps } from "../route-deps.ts";
import { parse } from "../validate.ts";

function sendVotingError(reply: FastifyReply, error: VotingError) {
  return sendError(reply, error, VOTING_ERROR_MESSAGES[error]);
}

function sendResultsError(reply: FastifyReply, error: ResultsError) {
  return sendError(reply, error, RESULTS_ERROR_MESSAGES[error]);
}

interface CodeParams {
  code: string;
}

/** Everything after the draft: the lineups, ballots, the tallies, and the owner's voting controls. */
export async function votingRoutes(
  app: FastifyInstance,
  { services, auth, optionalAuth, rateLimit }: RouteDeps,
) {
  const { voting, results } = services;

  /** The room code from the URL, normalized. Unknown formats are just rooms that don't exist. */
  function codeFrom(params: CodeParams): string | null {
    const result = RoomCodeSchema.safeParse(params.code);
    return result.success ? result.data : null;
  }

  app.get<{ Reply: FinishedRoomSummary[] }>(
    "/api/me/results",
    { preHandler: auth },
    async (request) => voting.listFinishedRoomsForPlayer(requirePlayer(request)),
  );

  app.get<{ Params: CodeParams; Reply: ResultsResponse }>(
    "/api/rooms/:code/results",
    { preHandler: optionalAuth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendResultsError(reply, "room_not_found");
      const result = await results.getResults(code, request.playerId);
      return result.ok ? result.value : sendResultsError(reply, result.error);
    },
  );

  app.get<{ Params: CodeParams; Reply: BallotResponse }>(
    "/api/rooms/:code/ballot",
    { preHandler: optionalAuth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendVotingError(reply, "room_not_found");
      const result = await voting.getBallot(code, request.playerId, request.signedOutOf);
      return result.ok ? result.value : sendVotingError(reply, result.error);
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
      if (!code) return sendVotingError(reply, "room_not_found");
      const body = parse(SubmitBallotRequestSchema, request.body);
      if (!body.ok) return sendError(reply, "validation_failed", body.message);
      const result = await voting.submitBallot(
        code,
        requirePlayer(request),
        body.data.ranking,
        request.signedOutOf,
      );
      return result.ok ? reply.code(201).send(result.value) : sendVotingError(reply, result.error);
    },
  );

  app.post<{ Params: CodeParams }>(
    "/api/rooms/:code/abstention",
    { preHandler: auth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendVotingError(reply, "room_not_found");
      const result = await voting.abstain(code, requirePlayer(request));
      return result.ok ? reply.code(204).send() : sendVotingError(reply, result.error);
    },
  );

  app.get<{ Params: CodeParams; Reply: VotesResponse }>(
    "/api/rooms/:code/votes",
    { preHandler: optionalAuth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendVotingError(reply, "room_not_found");
      const result = await voting.getVotes(code, request.playerId);
      return result.ok ? result.value : sendVotingError(reply, result.error);
    },
  );

  app.patch<{ Params: CodeParams; Reply: VotingView }>(
    "/api/rooms/:code/voting",
    { preHandler: auth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendVotingError(reply, "room_not_found");
      const body = parse(UpdateVotingRequestSchema, request.body);
      if (!body.ok) return sendError(reply, "validation_failed", body.message);
      const result = await voting.updateVoting(code, requirePlayer(request), body.data);
      return result.ok ? result.value : sendVotingError(reply, result.error);
    },
  );

  app.post<{ Params: CodeParams; Reply: VotingView }>(
    "/api/rooms/:code/voting/close",
    { preHandler: auth },
    async (request, reply) => {
      const code = codeFrom(request.params);
      if (!code) return sendVotingError(reply, "room_not_found");
      const result = await voting.closeVoting(code, requirePlayer(request));
      return result.ok ? result.value : sendVotingError(reply, result.error);
    },
  );
}
