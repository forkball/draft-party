import type { Ballot, BallotResponse, RoomView, VotesResponse, VotingView } from "@draft/api";
import { vi } from "vitest";
import type { VoteApi } from "#lib/voting/ballot.ts";
import { apiError } from "./api.ts";

export const NOW = Date.parse("2026-11-18T20:00:00Z");
export const lineups: BallotResponse["lineups"] = [
  { playerId: "ana", displayName: "Ana", color: null, lineupName: null },
  { playerId: "ben", displayName: "Ben", color: null, lineupName: null },
  { playerId: "cal", displayName: "Cal", color: null, lineupName: null },
];

export function votingView(overrides: Partial<VotingView> = {}): VotingView {
  return {
    format: "ranked",
    audience: "link",
    visibility: "private",
    windowHours: 24,
    // Voting opened 21 hours ago, so a 24-hour window has 3 hours left.
    opensAt: new Date(NOW - 21 * 3_600_000).toISOString(),
    naming: false,
    closesAt: new Date(NOW + 3 * 3_600_000).toISOString(),
    closed: false,
    ...overrides,
  };
}

export function ballotResponse(
  you: Partial<BallotResponse["you"]>,
  voting: Partial<VotingView> = {},
  players = lineups,
): BallotResponse {
  return {
    serverNow: NOW,
    voting: votingView(voting),
    anonymous: false,
    lineups: players,
    you: {
      voterKind: "player",
      candidates: [],
      lineup: null,
      ballot: null,
      abstained: false,
      opponentConceded: false,
      signedOutPlayer: false,
      ...you,
    },
  };
}

export const counts = (ballots: number): VotesResponse => ({
  final: false,
  ballots,
  tally: null,
});

export const owner = { you: { playerId: "p1", joined: true, isOwner: true } } as RoomView;
const notOwner = { you: { playerId: "p2", joined: true, isOwner: false } } as RoomView;

export function fakeVoteApi(overrides: Partial<VoteApi> = {}): VoteApi {
  return {
    ballot: vi.fn(async () => ballotResponse({})),
    votes: vi.fn(async () => counts(0)),
    room: vi.fn(async () => notOwner),
    results: vi.fn(async () => {
      throw apiError(403, "not_a_player");
    }),
    submit: vi.fn(async (ranking: string[]): Promise<Ballot> => ({ ranking, createdAt: "x" })),
    abstain: vi.fn(async () => {}),
    update: vi.fn(async () => votingView()),
    close: vi.fn(async () => votingView({ closed: true })),
    nameLineup: vi.fn(async (lineupName: string | null) => ({ lineupName })),
    ...overrides,
  };
}
