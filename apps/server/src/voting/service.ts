import {
  ALL_VOTED_GRACE_SEC,
  HOUR_MS,
  shortestWindowHours,
  type PlayerColor,
  type Ballot,
  type BallotResponse,
  type FinishedRoomSummary,
  type RoomSettings,
  type UpdateVotingRequest,
  type VotesResponse,
  type VotingView,
} from "@draft/api";
import {
  anonymize,
  ballotCandidates,
  checkBallot,
  hidesNames,
  tallyVotes,
  type BallotFormat,
  type VoterKind,
} from "@draft/game";
import type { PoolClient } from "pg";
import type { Pool } from "../db/pool.ts";
import { findRoomByCode } from "../db/queries/rooms.queries.ts";
import {
  type Json,
  closeVoting,
  countBallots,
  countPlayersDone,
  findAbstention,
  findBallot,
  insertAbstention,
  insertBallot,
  listBallots,
  listFinishedRoomsForPlayer,
  listLineups,
  updateVoting,
} from "../db/queries/votes.queries.ts";
import { playerOf, readSettings, withLockedRoom, type RoomRow } from "../db/rooms.ts";
import type { RoomEvents } from "../shared/room-events.ts";
import { fail, ok, type Result } from "../shared/result.ts";
import type { VotingError } from "./errors.ts";
import { isVotingClosed } from "../db/voting-window.ts";

/** How far back, and how many, finished rooms `GET /api/me/results` lists: the home page's recent results. */
const FINISHED_ROOMS_DAYS = 7;
export const FINISHED_ROOMS_LIMIT = 5;

/** A room whose draft has finished, so it has lineups and a voting window. */
interface VotingRoom {
  row: RoomRow;
  /** Fixed when the draft ended. */
  format: BallotFormat;
  settings: RoomSettings;
  /** Naming runs until then, and the window counts from it. */
  opensAt: Date;
  closesAt: Date;
}

interface Lineup {
  playerId: string;
  displayName: string;
  color: PlayerColor | null;
  lineupName: string | null;
  spent: number;
}

export interface VotingServiceOptions {
  db: Pool;
  events: RoomEvents;
  /** Epoch milliseconds. */
  clock: () => number;
}

/**
 * The voting rules around `@draft/game`'s ballot checks and tally: who may vote,
 * storing ballots, who sees the tallies when, and the owner's controls. Like the
 * room service, each method returns a Result for a broken rule and throws for
 * unexpected failures.
 */
export function createVotingService({ db, events, clock }: VotingServiceOptions) {
  /** The room's vote, or `voting_not_open` while it's still in the lobby or drafting. */
  function votingRoom(row: RoomRow): Result<VotingRoom, "voting_not_open"> {
    if (row.status !== "voting" && row.status !== "closed") return fail("voting_not_open");
    // All three are set when the draft completes.
    if (!row.voting_opens_at || !row.voting_closes_at || !row.ballot_format) {
      throw new Error(`room ${row.id} is ${row.status} without its voting window`);
    }
    return ok({
      row,
      // The column's check allows only the formats.
      format: row.ballot_format as BallotFormat,
      settings: readSettings(row.settings),
      opensAt: row.voting_opens_at,
      closesAt: row.voting_closes_at,
    });
  }

  function isClosed(room: VotingRoom, now: number) {
    return isVotingClosed(room.row, now);
  }

  /** The players are still naming their lineups, so no ballots yet. */
  function isNaming(room: VotingRoom, now: number) {
    return now < room.opensAt.getTime() && !isClosed(room, now);
  }

  function votingView(room: VotingRoom, now: number): VotingView {
    return {
      format: room.format,
      audience: room.settings.votingAudience,
      visibility: room.settings.visibility,
      windowHours: room.settings.votingWindowHours,
      opensAt: room.opensAt.toISOString(),
      naming: isNaming(room, now),
      closesAt: room.closesAt.toISOString(),
      closed: isClosed(room, now),
    };
  }

  async function lineupsOf(client: Pool | PoolClient, roomId: string): Promise<Lineup[]> {
    const rows = await listLineups.run({ room_id: roomId }, client);
    return rows.map((row) => ({ ...playerOf(row), lineupName: row.lineup_name, spent: row.spent }));
  }

  const plays = (lineups: Lineup[], playerId: string | null) =>
    playerId !== null && lineups.some((lineup) => lineup.playerId === playerId);

  /**
   * How `playerId` votes in this room, or `null` if they can't. A guest whose
   * browser an account signed out of (`signedOutOf`) can't vote with the crowd
   * in that account's rooms: it would be the same person voting twice.
   */
  function voterKindOf(
    room: VotingRoom,
    lineups: Lineup[],
    playerId: string | null,
    signedOutOf: string | null = null,
  ): VoterKind | null {
    if (plays(lineups, playerId)) return "player";
    if (plays(lineups, signedOutOf)) return null;
    return room.settings.votingAudience === "players" ? null : "crowd";
  }

  /** The result so far, from every ballot in, the players' and the crowd's alike. */
  async function tallyOf(
    client: Pool | PoolClient,
    roomId: string,
    format: BallotFormat,
    lineups: Lineup[],
  ) {
    const rows = await listBallots.run({ room_id: roomId }, client);
    return tallyVotes(
      format,
      lineups,
      rows.map((ballot) => ({
        ranking: ballot.ranking as string[],
        voter: ballot.voter_player_id,
      })),
    );
  }

  async function ballotOf(client: Pool | PoolClient, roomId: string, playerId: string | null) {
    if (playerId === null) return null;
    const [row] = await findBallot.run({ room_id: roomId, voter_player_id: playerId }, client);
    return row ? toBallot(row) : null;
  }

  /** Whether `playerId` abstained. Abstaining is final, so they never vote afterwards. */
  async function abstainedIn(client: Pool | PoolClient, roomId: string, playerId: string | null) {
    if (playerId === null) return false;
    const rows = await findAbstention.run({ room_id: roomId, player_id: playerId }, client);
    return rows.length > 0;
  }

  /**
   * Whether `playerId` is in a head-to-head room whose other player has voted.
   * That vote can only be a concession to `playerId`, which settles the players'
   * pick, so `playerId` has nothing left to vote on.
   */
  async function opponentConceded(
    client: Pool | PoolClient,
    room: VotingRoom,
    lineups: Lineup[],
    playerId: string | null,
  ) {
    if (room.format !== "head_to_head") return false;
    if (!lineups.some((lineup) => lineup.playerId === playerId)) return false;
    const opponent = lineups.find((lineup) => lineup.playerId !== playerId)!;
    return (await ballotOf(client, room.row.id, opponent.playerId)) !== null;
  }

  /**
   * In a players-only vote, once every player has voted (or has nothing left
   * to vote on), nobody else is coming, so the remaining time drops to a few
   * seconds. It never extends a window that's already shorter. Only players
   * vote here, so their ballots and abstentions say who's done; head-to-head,
   * one ballot is a concession, which leaves nothing for either player.
   */
  async function shortenIfAllVoted(
    client: PoolClient,
    room: VotingRoom,
    lineups: Lineup[],
    now: number,
  ) {
    if (room.settings.votingAudience !== "players") return;
    const deadline = now + ALL_VOTED_GRACE_SEC * 1000;
    if (room.closesAt.getTime() <= deadline) return;
    const [counts] = await countPlayersDone.run({ room_id: room.row.id }, client);
    const { ballots, abstentions } = counts!;
    const conceded = room.format === "head_to_head" && ballots > 0;
    if (!conceded && ballots + abstentions < lineups.length) return;
    await updateVoting.run(
      { id: room.row.id, settings: room.settings, voting_closes_at: new Date(deadline) },
      client,
    );
  }

  /** The room with this code, if its vote has started. */
  async function findVotingRoom(code: string): Promise<Result<VotingRoom, VotingError>> {
    const [row] = await findRoomByCode.run({ code }, db);
    if (!row) return fail("room_not_found");
    return votingRoom(row);
  }

  /** Runs `fn` with the room's row locked, so ballots, changes and closing happen one at a time. */
  async function withVotingRoom<T>(
    code: string,
    fn: (client: PoolClient, room: VotingRoom, now: number) => Promise<Result<T, VotingError>>,
  ): Promise<Result<T, VotingError>> {
    return withLockedRoom(db, code, async (client, row) => {
      const room = votingRoom(row);
      if (!room.ok) return room;
      return fn(client, room.value, clock());
    });
  }

  /** The owner's changes, while voting is open. */
  async function ownerChange(
    code: string,
    playerId: string,
    change: (
      client: PoolClient,
      room: VotingRoom,
      now: number,
    ) => Promise<Result<VotingRoom, VotingError>>,
  ): Promise<Result<VotingView, VotingError>> {
    const result = await withVotingRoom(code, async (client, room, now) => {
      if (room.row.owner_player_id !== playerId) return fail("not_owner");
      if (isClosed(room, now)) return fail("voting_closed");
      const changed = await change(client, room, now);
      if (!changed.ok) return changed;
      return ok(votingView(changed.value, now));
    });
    // The room's settings or status changed: the room server pushes it to players.
    if (result.ok) {
      events.emit("roomChanged", code);
      events.emit("votesChanged", code);
    }
    return result;
  }

  /** Tells the vote page's watchers once a change is committed, so they don't wait for a poll. */
  function announcingVotes<T>(code: string, result: Result<T, VotingError>) {
    if (result.ok) events.emit("votesChanged", code);
    return result;
  }

  return {
    /** The ballot: the format, the lineups, and how the viewer (if any) votes or voted. */
    async getBallot(
      code: string,
      viewerId: string | null,
      signedOutOf: string | null = null,
    ): Promise<Result<BallotResponse, VotingError>> {
      const found = await findVotingRoom(code);
      if (!found.ok) return found;
      const room = found.value;
      const { row } = room;
      const lineups = await lineupsOf(db, row.id);
      const voterKind = voterKindOf(room, lineups, viewerId, signedOutOf);
      const conceded = await opponentConceded(db, room, lineups, viewerId);
      const now = clock();
      const voting = votingView(room, now);
      const anonymous = hidesNames({
        votingOpen: !voting.closed,
        isPlayer: plays(lineups, viewerId),
      });
      const shown = anonymous ? anonymize(row.id, lineups) : lineups;
      // In the order shown, so a ballot that starts in draft order can't give it away.
      const ids = shown.map((lineup) => lineup.playerId);
      return ok({
        serverNow: now,
        voting,
        anonymous,
        lineups: shown.map(({ playerId, displayName, color, lineupName }) => ({
          playerId,
          displayName,
          color,
          lineupName,
        })),
        you: {
          voterKind,
          candidates: voterKind
            ? ballotCandidates(room.format, ids, voterKind === "player" ? viewerId : null)
            : [],
          lineup: plays(lineups, viewerId) ? viewerId : null,
          ballot: await ballotOf(db, row.id, viewerId),
          abstained: await abstainedIn(db, row.id, viewerId),
          opponentConceded: conceded,
          signedOutPlayer: !plays(lineups, viewerId) && plays(lineups, signedOutOf),
        },
      });
    },

    /**
     * Casts `voterId`'s ballot: player IDs, best first. Ballots are final, so a
     * second one fails with `already_voted` and leaves the first as it was. So is
     * abstaining: a player who abstained gets `already_abstained`.
     */
    async submitBallot(
      code: string,
      voterId: string,
      ranking: string[],
      signedOutOf: string | null = null,
    ): Promise<Result<Ballot, VotingError>> {
      const result = await withVotingRoom(code, async (client, room, now) => {
        if (isClosed(room, now)) return fail("voting_closed");
        if (isNaming(room, now)) return fail("naming_open");
        const lineups = await lineupsOf(client, room.row.id);
        const voterKind = voterKindOf(room, lineups, voterId, signedOutOf);
        if (!voterKind) return fail("not_eligible");
        if (await ballotOf(client, room.row.id, voterId)) return fail("already_voted");
        if (await abstainedIn(client, room.row.id, voterId)) return fail("already_abstained");
        if (await opponentConceded(client, room, lineups, voterId)) {
          return fail("opponent_conceded");
        }

        const ids = lineups.map((lineup) => lineup.playerId);
        const voter = voterKind === "player" ? voterId : null;
        const check = checkBallot(room.format, ids, voter, ranking);
        if (check !== "ok") return fail(check);

        const [inserted] = await insertBallot.run(
          {
            room_id: room.row.id,
            voter_player_id: voterId,
            voter_kind: voterKind,
            // pg sends a JS array as a Postgres array, not as JSON.
            ranking: JSON.stringify(ranking),
            created_at: new Date(now),
          },
          client,
        );
        // The room's row is locked, so this only happens if that lock is ever dropped.
        if (!inserted) return fail("already_voted");
        await shortenIfAllVoted(client, room, lineups, now);
        return ok(toBallot(inserted));
      });
      return announcingVotes(code, result);
    },

    /**
     * Records that player `playerId` won't vote, which shows them the live
     * standings. Final, like a ballot: they can't vote afterwards. Abstaining
     * again changes nothing. The crowd can't abstain.
     */
    async abstain(code: string, playerId: string): Promise<Result<void, VotingError>> {
      const result = await withVotingRoom(code, async (client, room, now) => {
        if (isClosed(room, now)) return fail("voting_closed");
        if (isNaming(room, now)) return fail("naming_open");
        const lineups = await lineupsOf(client, room.row.id);
        if (voterKindOf(room, lineups, playerId) !== "player") return fail("not_eligible");
        if (await ballotOf(client, room.row.id, playerId)) return fail("already_voted");
        if (await opponentConceded(client, room, lineups, playerId)) {
          return fail("opponent_conceded");
        }
        await insertAbstention.run(
          { room_id: room.row.id, player_id: playerId, created_at: new Date(now) },
          client,
        );
        await shortenIfAllVoted(client, room, lineups, now);
        return ok(undefined);
      });
      return announcingVotes(code, result);
    },

    /**
     * The ballot counts, and the tallies for whoever may see them: while voting
     * is open, anyone who's voted, and players who've abstained or been conceded
     * to; once it closes, everyone. Abstentions aren't counted.
     */
    async getVotes(
      code: string,
      viewerId: string | null,
    ): Promise<Result<VotesResponse, VotingError>> {
      const found = await findVotingRoom(code);
      if (!found.ok) return found;
      const room = found.value;
      const { row } = room;
      const final = isClosed(room, clock());
      const [counts] = await countBallots.run({ room_id: row.id }, db);
      const ballots = counts!.players + counts!.crowd;

      const lineups = await lineupsOf(db, row.id);
      let visible = final;
      if (!visible && viewerId !== null) {
        const ballot = await findBallot.run({ room_id: row.id, voter_player_id: viewerId }, db);
        visible =
          ballot.length > 0 ||
          (await abstainedIn(db, row.id, viewerId)) ||
          (await opponentConceded(db, room, lineups, viewerId));
      }
      if (!visible) return ok({ final, ballots, tally: null });
      return ok({ final, ballots, tally: await tallyOf(db, row.id, room.format, lineups) });
    },

    /**
     * Changes who can vote, or the window. Owner only, while voting is open. The
     * window counts from when voting opened, so one that has already run out
     * fails with `window_passed`: ending voting is what closing it early is for.
     */
    async updateVoting(
      code: string,
      playerId: string,
      patch: UpdateVotingRequest,
    ): Promise<Result<VotingView, VotingError>> {
      return ownerChange(code, playerId, async (client, room, now) => {
        const settings: RoomSettings = {
          ...room.settings,
          ...(patch.audience !== undefined && { votingAudience: patch.audience }),
          ...(patch.windowHours !== undefined && { votingWindowHours: patch.windowHours }),
        };
        const opensAt = room.opensAt.getTime();
        if (
          patch.windowHours !== undefined &&
          patch.windowHours < shortestWindowHours(opensAt, now)
        ) {
          return fail("window_passed");
        }
        const closesAt = new Date(opensAt + settings.votingWindowHours * HOUR_MS);
        const [ended] = await updateVoting.run(
          { id: room.row.id, settings, voting_closes_at: closesAt },
          client,
        );
        return ok({ ...room, row: { ...room.row, ...ended }, settings, closesAt });
      });
    },

    /** Ends voting now. Owner only, while voting is open. */
    async closeVoting(code: string, playerId: string): Promise<Result<VotingView, VotingError>> {
      return ownerChange(code, playerId, async (client, room, now) => {
        const closedAt = new Date(now);
        const [ended] = await closeVoting.run(
          { id: room.row.id, voting_closed_at: closedAt },
          client,
        );
        return ok({ ...room, row: { ...room.row, ...ended, status: "closed" } });
      });
    },

    /**
     * The player's rooms whose vote ended in the past week, most recent first,
     * with who won. They've left the player's active rooms.
     */
    async listFinishedRoomsForPlayer(playerId: string): Promise<FinishedRoomSummary[]> {
      const now = clock();
      const rows = await listFinishedRoomsForPlayer.run(
        {
          player_id: playerId,
          now: new Date(now),
          since: new Date(now - FINISHED_ROOMS_DAYS * 24 * HOUR_MS),
          limit: FINISHED_ROOMS_LIMIT,
        },
        db,
      );
      return Promise.all(
        rows.map(async (row) => {
          const lineups = await lineupsOf(db, row.id);
          // The column's check allows only the formats.
          const format = row.ballot_format as BallotFormat;
          const { winners } = await tallyOf(db, row.id, format, lineups);
          return {
            code: row.code,
            players: row.player_count,
            votingEndedAt: row.ended_at.toISOString(),
            // Lineups are in draft order, so the winners are too.
            winners: lineups
              .filter((lineup) => winners.includes(lineup.playerId))
              .map((lineup) => lineup.displayName),
            youWon: winners.includes(playerId),
          };
        }),
      );
    },
  };
}

function toBallot(row: { ranking: Json; created_at: Date }): Ballot {
  return { ranking: row.ranking as string[], createdAt: row.created_at.toISOString() };
}

export type VotingService = ReturnType<typeof createVotingService>;
