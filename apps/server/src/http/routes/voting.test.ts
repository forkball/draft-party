import type {
  BallotResponse,
  FinishedRoomSummary,
  ResultsResponse,
  RoomSettingsPatch,
  VotesResponse,
  VotingView,
} from "@draft/api";
import { ERROR_STATUS } from "@draft/api";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createGuestTokens } from "../../auth/guest-token.ts";
import type { Services } from "../../services.ts";
import { testCatalog } from "../../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../../test/database.ts";
import { call, createRoom, join, newGuest, type TestGuest } from "../../test/http.ts";
import { createTestServices, TEST_GUEST_TOKEN_SECRET } from "../../test/services.ts";
import { finishDraft } from "../../test/voting.ts";
import type { VotingError } from "../../voting/errors.ts";
import { ERROR_MESSAGES } from "../errors.ts";
import { buildApp } from "../app.ts";

const HOUR = 3_600_000;
/** When the drafts in these tests finish. */
const DONE = Date.parse("2026-11-18T12:00:00Z");

describeWithDatabase("voting routes", () => {
  const db = useTestDatabase();
  let now: number;
  let services: Services;
  let app: FastifyInstance;

  beforeAll(() => {
    services = createTestServices(db.url, {}, { clock: () => now, catalog: testCatalog() });
    app = buildApp(services);
  });
  afterAll(async () => {
    await app.close();
    await services.close();
  });
  beforeEach(() => {
    now = DONE + HOUR;
  });

  /** A finished 2-player draft: Ana owns it, Ben spent less. Voting opens `namingMs` after it. */
  async function voting(settings: RoomSettingsPatch = {}, namingMs = 0) {
    const ana = await newGuest(app);
    const ben = await newGuest(app);
    const { code } = await createRoom(app, ana, { displayName: "Ana", settings });
    await join(app, ben, code, "Ben");
    await finishDraft(db.pool, services.rooms, {
      code,
      ownerId: ana.playerId,
      spent: { [ana.playerId]: 25, [ben.playerId]: 20 },
      completedAt: DONE,
      namingMs,
    });
    return { code, ana, ben };
  }

  /** The response must be this error, with its status and message. */
  function expectError(response: { statusCode: number; json(): unknown }, code: VotingError) {
    expect(response.statusCode).toBe(ERROR_STATUS[code]);
    expect(response.json()).toEqual({ error: { code, message: ERROR_MESSAGES[code] } });
  }

  const ballot = (guest: TestGuest | null, code: string, ranking: string[]) =>
    call(app, guest, "POST", `/api/rooms/${code}/ballot`, { ranking });

  describe("GET /api/rooms/:code/ballot", () => {
    test("returns the ballot for a player", async () => {
      const { code, ana, ben } = await voting();
      const response = await call(app, ana, "GET", `/api/rooms/${code.toLowerCase()}/ballot`);
      expect(response.statusCode).toBe(200);
      // What a ballot holds is tested against the voting service.
      expect(response.json<BallotResponse>()).toMatchObject({
        you: { voterKind: "player", candidates: [ben.playerId] },
      });
    });

    test("works without a token", async () => {
      const { code } = await voting({ votingAudience: "link" });
      const response = await call(app, null, "GET", `/api/rooms/${code}/ballot`);
      expect(response.statusCode).toBe(200);
      expect(response.json<BallotResponse>().you.voterKind).toBe("crowd");
    });

    test("returns 409 voting_not_open before the draft has finished", async () => {
      const { code } = await createRoom(app, await newGuest(app));
      expectError(await call(app, null, "GET", `/api/rooms/${code}/ballot`), "voting_not_open");
    });

    test.each(["ZZZZZZ", "nope"])("returns 404 for the code %s", async (code) => {
      expectError(await call(app, null, "GET", `/api/rooms/${code}/ballot`), "room_not_found");
    });
  });

  describe("POST /api/rooms/:code/ballot", () => {
    test("casts a ballot, returning 201 and the ballot", async () => {
      const { code, ana, ben } = await voting();
      const response = await ballot(ana, code, [ben.playerId]);
      expect(response.statusCode).toBe(201);
      expect(response.json()).toEqual({
        ranking: [ben.playerId],
        createdAt: new Date(now).toISOString(),
      });
    });

    test.each([
      { name: "an outsider in a players-only room", error: "not_eligible" },
      { name: "a vote for your own lineup", error: "own_lineup" },
      { name: "a ranking with someone not in the room", error: "incomplete_ranking" },
      { name: "a second ballot", error: "already_voted" },
      { name: "a ballot after abstaining", error: "already_abstained" },
      { name: "a ballot after the opponent conceded", error: "opponent_conceded" },
      { name: "a ballot after the owner closed voting", error: "voting_closed" },
    ] as const)("returns the right error for $name", async ({ error }) => {
      const { code, ana, ben } = await voting();
      const stranger = await newGuest(app);
      const response = {
        not_eligible: () => ballot(stranger, code, [ana.playerId]),
        own_lineup: () => ballot(ana, code, [ana.playerId]),
        incomplete_ranking: () => ballot(ana, code, [stranger.playerId]),
        already_voted: async () => {
          await ballot(ana, code, [ben.playerId]);
          return ballot(ana, code, [ben.playerId]);
        },
        already_abstained: async () => {
          await call(app, ana, "POST", `/api/rooms/${code}/abstention`);
          return ballot(ana, code, [ben.playerId]);
        },
        opponent_conceded: async () => {
          await ballot(ana, code, [ben.playerId]);
          return ballot(ben, code, [ana.playerId]);
        },
        voting_closed: async () => {
          await call(app, ana, "POST", `/api/rooms/${code}/voting/close`);
          return ballot(ben, code, [ana.playerId]);
        },
      }[error];
      expectError(await response(), error);
    });

    test("needs a guest token", async () => {
      const { code, ben } = await voting({ votingAudience: "link" });
      const response = await ballot(null, code, [ben.playerId]);
      expect(response.statusCode).toBe(401);
    });

    test.each([
      { body: {}, field: "ranking" },
      { body: { ranking: [] }, field: "ranking" },
      { body: { ranking: ["ana"] }, field: "ranking.0" },
      { body: { ranking: [], extra: 1 }, field: "extra" },
    ])("rejects $body, naming $field", async ({ body, field }) => {
      const { code, ana } = await voting();
      const response = await call(app, ana, "POST", `/api/rooms/${code}/ballot`, body);
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("validation_failed");
      expect(response.json().error.message).toContain(field);
    });

    test("returns 429 when one guest submits too quickly", async () => {
      const { code, ana } = await voting();
      const statuses: number[] = [];
      for (let i = 0; i < 6; i++)
        statuses.push((await ballot(ana, code, [ana.playerId])).statusCode);
      expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
    });

    test("returns 429 when one IP submits too quickly, across guests", async () => {
      const { code, ana } = await voting({ votingAudience: "link" });
      const statuses: number[] = [];
      for (let i = 0; i < 21; i++) {
        const guest = { ...(await newGuest(app)), ip: "203.0.113.50" };
        statuses.push((await ballot(guest, code, [ana.playerId])).statusCode);
      }
      expect(statuses.slice(0, 20)).toEqual(Array(20).fill(201));
      expect(statuses[20]).toBe(429);
    });
  });

  describe("a guest made when an account signed out of its browser", () => {
    test("is told to sign in, and can't vote with the crowd, in that account's rooms", async () => {
      const { code, ana, ben } = await voting({ votingAudience: "link" });
      const tokens = createGuestTokens(TEST_GUEST_TOKEN_SECRET);
      const issued = tokens.issue(ana.playerId);
      const guest = { token: issued.token, playerId: issued.playerId, ip: "203.0.113.90" };

      const mine = await call(app, guest, "GET", `/api/rooms/${code}/ballot`);
      expect(mine.json<BallotResponse>().you).toMatchObject({
        voterKind: null,
        signedOutPlayer: true,
      });
      expectError(await ballot(guest, code, [ana.playerId, ben.playerId]), "not_eligible");
    });
  });

  describe("POST /api/rooms/:code/abstention", () => {
    const abstain = (guest: TestGuest | null, code: string) =>
      call(app, guest, "POST", `/api/rooms/${code}/abstention`);

    test("a player abstains, and then sees the live tallies", async () => {
      const { code, ana } = await voting();
      const response = await abstain(ana, code);
      expect(response.statusCode).toBe(204);
      expect(response.body).toBe("");
      const mine = await call(app, ana, "GET", `/api/rooms/${code}/ballot`);
      expect(mine.json<BallotResponse>().you.abstained).toBe(true);
      const votes = await call(app, ana, "GET", `/api/rooms/${code}/votes`);
      expect(votes.json<VotesResponse>().tally).not.toBeNull();
    });

    test("an outsider can't abstain", async () => {
      const { code } = await voting({ votingAudience: "link" });
      expectError(await abstain(await newGuest(app), code), "not_eligible");
    });

    test("needs a token", async () => {
      const { code } = await voting();
      expect((await abstain(null, code)).statusCode).toBe(401);
    });

    test("a code that isn't a room code is a room that doesn't exist", async () => {
      const { ana } = await voting();
      expectError(await abstain(ana, "nope!"), "room_not_found");
    });
  });

  describe("GET /api/rooms/:code/votes", () => {
    test("while open, a player who has voted sees the tallies", async () => {
      const { code, ana, ben } = await voting();
      await ballot(ana, code, [ben.playerId]);
      const response = await call(app, ana, "GET", `/api/rooms/${code}/votes`);
      expect(response.statusCode).toBe(200);
      const votes = response.json<VotesResponse>();
      expect(votes).toMatchObject({ final: false, ballots: 1 });
      expect(votes.tally?.winners).toEqual([ben.playerId]);
    });

    test("while open, the player who was conceded to sees the live tallies", async () => {
      const { code, ana, ben } = await voting();
      await ballot(ana, code, [ben.playerId]);
      const votes = (await call(app, ben, "GET", `/api/rooms/${code}/votes`)).json<VotesResponse>();
      expect(votes.tally?.winners).toEqual([ben.playerId]);
    });

    test.each(["a player who hasn't voted", "a request with no token"])(
      "while open, %s only sees the ballot count",
      async (who) => {
        const { code, ana, ben } = await voting({ votingAudience: "link" });
        // A player's ballot would be a concession, which shows the other player the tallies.
        await ballot(await newGuest(app), code, [ana.playerId]);
        const viewer = who === "a request with no token" ? null : ben;
        const response = await call(app, viewer, "GET", `/api/rooms/${code}/votes`);
        expect(response.json()).toEqual({
          final: false,
          ballots: 1,
          tally: null,
        });
      },
    );

    test("once the window has run out, anyone sees the final tallies", async () => {
      const { code, ana, ben } = await voting();
      await ballot(ana, code, [ben.playerId]);
      now = DONE + 24 * HOUR;
      const votes = (
        await call(app, null, "GET", `/api/rooms/${code}/votes`)
      ).json<VotesResponse>();
      expect(votes.final).toBe(true);
      expect(votes.tally?.winners).toEqual([ben.playerId]);
    });
  });

  describe("PATCH /api/rooms/:code/voting", () => {
    test("the owner changes the audience and window", async () => {
      const { code, ana } = await voting();
      const response = await call(app, ana, "PATCH", `/api/rooms/${code}/voting`, {
        audience: "public",
        windowHours: 48,
      });
      expect(response.statusCode).toBe(200);
      expect(response.json<VotingView>()).toEqual({
        format: "head_to_head",
        audience: "public",
        visibility: "private",
        windowHours: 48,
        opensAt: new Date(DONE).toISOString(),
        naming: false,
        closesAt: new Date(DONE + 48 * HOUR).toISOString(),
        closed: false,
      });
    });

    test("returns 403 for anyone else", async () => {
      const { code, ben } = await voting();
      const response = await call(app, ben, "PATCH", `/api/rooms/${code}/voting`, {
        audience: "public",
      });
      expectError(response, "not_owner");
    });

    test("rejects a bad window", async () => {
      const { code, ana } = await voting();
      const response = await call(app, ana, "PATCH", `/api/rooms/${code}/voting`, {
        windowHours: 0,
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().error.message).toContain("windowHours");
    });

    test("needs a guest token", async () => {
      const { code } = await voting();
      const response = await call(app, null, "PATCH", `/api/rooms/${code}/voting`, {});
      expect(response.statusCode).toBe(401);
    });
  });

  describe("POST /api/rooms/:code/voting/close", () => {
    test("the owner closes voting early", async () => {
      const { code, ana } = await voting();
      const response = await call(app, ana, "POST", `/api/rooms/${code}/voting/close`);
      expect(response.statusCode).toBe(200);
      expect(response.json<VotingView>().closed).toBe(true);
      const room = await call(app, null, "GET", `/api/rooms/${code}`);
      expect(room.json().status).toBe("closed");
    });

    test.each([
      { who: "anyone else", error: "not_owner" },
      { who: "the owner, a second time", error: "voting_closed" },
    ] as const)("returns $error for $who", async ({ error }) => {
      const { code, ana, ben } = await voting();
      await call(app, ana, "POST", `/api/rooms/${code}/voting/close`);
      const caller = error === "not_owner" ? ben : ana;
      expectError(await call(app, caller, "POST", `/api/rooms/${code}/voting/close`), error);
    });
  });

  describe("GET /api/me/results", () => {
    test("lists the guest's rooms whose vote has ended", async () => {
      const { code, ana, ben } = await voting();
      await call(app, ana, "POST", `/api/rooms/${code}/voting/close`);
      const response = await call(app, ana, "GET", "/api/me/results");
      expect(response.statusCode).toBe(200);
      // Nobody voted, so Ben wins for spending less.
      expect(response.json<FinishedRoomSummary[]>()).toEqual([
        {
          code,
          players: 2,
          votingEndedAt: new Date(now).toISOString(),
          winners: ["Ben"],
          youWon: false,
        },
      ]);
      const forBen = await call(app, ben, "GET", "/api/me/results");
      expect(forBen.json<FinishedRoomSummary[]>()[0]!.youWon).toBe(true);
    });

    test("returns 401 without a token", async () => {
      expect((await call(app, null, "GET", "/api/me/results")).statusCode).toBe(401);
    });
  });

  describe("GET /api/rooms/:code/results", () => {
    test("in a link room, anyone gets every lineup", async () => {
      const { code, ana, ben } = await voting({ votingAudience: "link" });
      const response = await call(app, null, "GET", `/api/rooms/${code.toLowerCase()}/results`);
      expect(response.statusCode).toBe(200);
      const results = response.json<ResultsResponse>();
      expect(results).toMatchObject({ code, status: "voting", votingAudience: "link" });
      expect(results.players).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ playerId: ana.playerId, spent: 25, remaining: 5 }),
          expect.objectContaining({ playerId: ben.playerId, spent: 20, remaining: 10 }),
        ]),
      );
    });

    test("in a players-only room, a player gets them and anyone else gets 403", async () => {
      const { code, ben } = await voting();
      expect((await call(app, ben, "GET", `/api/rooms/${code}/results`)).statusCode).toBe(200);
      for (const viewer of [await newGuest(app), null]) {
        const response = await call(app, viewer, "GET", `/api/rooms/${code}/results`);
        expect(response.statusCode).toBe(403);
        expect(response.json()).toEqual({
          error: { code: "not_a_player", message: ERROR_MESSAGES.not_a_player },
        });
      }
    });

    test("returns 409 draft_not_finished before the draft has finished", async () => {
      const { code } = await createRoom(app, await newGuest(app));
      const response = await call(app, null, "GET", `/api/rooms/${code}/results`);
      expect(response.statusCode).toBe(409);
      expect(response.json().error.code).toBe("draft_not_finished");
    });

    test("returns 404 for an unknown room", async () => {
      const response = await call(app, null, "GET", "/api/rooms/ZZZZZZ/results");
      expect(response.statusCode).toBe(404);
    });
  });
  describe("PATCH /api/rooms/:code/lineups/me", () => {
    const name = (guest: TestGuest | null, code: string, lineupName: unknown) =>
      call(app, guest, "PATCH", `/api/rooms/${code}/lineups/me`, { lineupName });
    /** A finished draft whose players are naming their lineups. */
    async function naming(settings: RoomSettingsPatch = {}) {
      const room = await voting(settings, 60_000);
      now = DONE + 1_000;
      return room;
    }

    test("a player names their lineup, normalized, and clears it with null", async () => {
      const { code, ana } = await naming();
      const named = await name(ana, code.toLowerCase(), "  Ana Fest ");
      expect(named.statusCode).toBe(200);
      expect(named.json()).toEqual({ lineupName: "Ana Fest" });
      const cleared = await name(ana, code, null);
      expect(cleared.json()).toEqual({ lineupName: null });
    });

    test.each(["", "   ", "x".repeat(41), "a\u200bb"])("rejects %j", async (lineupName) => {
      const { code, ana } = await naming();
      const response = await name(ana, code, lineupName);
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("validation_failed");
    });

    test("returns 403 not_a_player for anyone else", async () => {
      const { code } = await naming({ votingAudience: "public" });
      const response = await name(await newGuest(app), code, "Gatecrash");
      expect(response.statusCode).toBe(403);
      expect(response.json().error.code).toBe("not_a_player");
    });

    test("returns 409 naming_closed once voting has opened", async () => {
      const { code, ana } = await voting();
      const response = await name(ana, code, "Too late");
      expect(response.statusCode).toBe(409);
      expect(response.json()).toEqual({
        error: { code: "naming_closed", message: ERROR_MESSAGES.naming_closed },
      });
    });

    test("ballots wait for naming: 409 naming_open", async () => {
      const { code, ana, ben } = await naming();
      expectError(await ballot(ana, code, [ben.playerId]), "naming_open");
    });

    test("needs a guest token", async () => {
      const { code } = await naming();
      expect((await name(null, code, "Anon")).statusCode).toBe(401);
    });
  });

  describe("rate limits", () => {
    test.each([
      ["PATCH", "lineups/me", { lineupName: "Fest" }],
      ["POST", "abstention", undefined],
      ["PATCH", "voting", { windowHours: 12 }],
      ["POST", "voting/close", undefined],
    ] as const)("limits %s /api/rooms/:code/%s per player", async (method, path, body) => {
      const guest = await newGuest(app);
      const statuses: number[] = [];
      for (let i = 0; i < 31; i++)
        statuses.push(
          (await call(app, guest, method, `/api/rooms/ZZZZZZ/${path}`, body)).statusCode,
        );
      expect(statuses.slice(0, 30)).toEqual(Array(30).fill(404));
      expect(statuses[30]).toBe(429);
    });

    test.each(["/api/rooms/ZZZZZZ/results", "/api/rooms/ZZZZZZ/ballot", "/api/rooms/ZZZZZZ/votes"])(
      "limits GET %s per IP, loosely enough for polling",
      async (url) => {
        const guest = await newGuest(app);
        const statuses: number[] = [];
        for (let i = 0; i < 241; i++)
          statuses.push((await call(app, guest, "GET", url)).statusCode);
        expect(statuses.slice(0, 240)).not.toContain(429);
        expect(statuses[240]).toBe(429);
      },
    );
  });
});
