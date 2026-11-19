import type { ArtistSuggestionView, AuthResponse } from "@draft/api";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { testCatalog } from "../../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../../test/database.ts";
import { buildTestApp, call, newGuest, type TestGuest } from "../../test/http.ts";

describeWithDatabase("admin routes", () => {
  const db = useTestDatabase();
  let app: FastifyInstance;

  beforeAll(() => {
    app = buildTestApp(db.url, {}, { catalog: testCatalog() });
  });
  afterAll(() => app.close());

  let count = 0;
  /** A signed-in player: their guest, calling with an account token. */
  async function account(admin = false): Promise<TestGuest> {
    count++;
    const guest = await newGuest(app);
    const response = await call(app, guest, "POST", "/api/auth/sign-up", {
      username: `admin${count}`,
      email: `admin${count}@example.com`,
      password: "a test password",
    });
    const { token } = response.json<AuthResponse>();
    if (admin) {
      await db.pool.query("update accounts set is_admin = true where player_id = $1", [
        guest.playerId,
      ]);
    }
    return { ...guest, token };
  }

  const suggest = (who: TestGuest, body: object) =>
    call(app, who, "POST", "/api/artist-suggestions", body).then((r) => r.json<{ id: string }>());
  const list = (who: TestGuest | null, status?: string) =>
    call(app, who, "GET", `/api/admin/artist-suggestions${status ? `?status=${status}` : ""}`);

  describe("who can review", () => {
    test.each([
      { who: "nobody", status: 401, code: "unauthorized" },
      { who: "a guest", status: 403, code: "not_signed_in" },
      { who: "an account that isn't an admin", status: 403, code: "not_admin" },
    ])("$who gets $status $code", async ({ who, status, code }) => {
      const caller =
        who === "nobody" ? null : who === "a guest" ? await newGuest(app) : await account();
      for (const response of [
        await list(caller),
        await call(app, caller, "PATCH", `/api/admin/artist-suggestions/${crypto.randomUUID()}`, {
          status: "accepted",
        }),
      ]) {
        expect(response.statusCode).toBe(status);
        expect(response.json().error.code).toBe(code);
      }
    });

    test("an admin's account says so", async () => {
      const admin = await account(true);
      const me = await call(app, admin, "GET", "/api/me");
      expect(me.json().account.isAdmin).toBe(true);
    });
  });

  describe("GET /api/admin/artist-suggestions", () => {
    test("lists the open suggestions newest first, with who sent them", async () => {
      const admin = await account(true);
      const fromGuest = await suggest(await newGuest(app), {
        kind: "tier",
        artistId: "artist-9",
        tier: 1,
        note: "Huge now",
      });
      const fromAccount = await suggest(await account(), { kind: "add", name: "Big Thief" });

      const response = await list(admin);
      expect(response.statusCode).toBe(200);
      const open = response.json<ArtistSuggestionView[]>();
      const ours = open.filter((s) => [fromGuest.id, fromAccount.id].includes(s.id));
      expect(ours).toEqual([
        {
          id: fromAccount.id,
          kind: "add",
          artistId: null,
          artistName: "Big Thief",
          currentTier: null,
          suggestedTier: null,
          note: null,
          status: "open",
          createdAt: expect.any(String),
          submittedBy: `admin${count}`,
        },
        {
          id: fromGuest.id,
          kind: "tier",
          artistId: "artist-9",
          artistName: "Artist 9",
          currentTier: 2,
          suggestedTier: 1,
          note: "Huge now",
          status: "open",
          createdAt: expect.any(String),
          submittedBy: null,
        },
      ]);
    });

    test("rejects an unknown status", async () => {
      const response = await list(await account(true), "maybe");
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("validation_failed");
    });
  });

  describe("PATCH /api/admin/artist-suggestions/:id", () => {
    test("moves a suggestion between statuses", async () => {
      const admin = await account(true);
      const { id } = await suggest(await newGuest(app), { kind: "other", note: "Duplicate" });
      const ids = async (status: string) =>
        (await list(admin, status)).json<ArtistSuggestionView[]>().map((s) => s.id);

      const accepted = await call(app, admin, "PATCH", `/api/admin/artist-suggestions/${id}`, {
        status: "accepted",
      });
      expect(accepted.statusCode).toBe(204);
      expect(await ids("accepted")).toContain(id);
      expect(await ids("open")).not.toContain(id);

      await call(app, admin, "PATCH", `/api/admin/artist-suggestions/${id}`, { status: "open" });
      expect(await ids("open")).toContain(id);
    });

    test.each(["not-a-uuid", crypto.randomUUID()])("returns 404 for the id %s", async (id) => {
      const response = await call(
        app,
        await account(true),
        "PATCH",
        `/api/admin/artist-suggestions/${id}`,
        { status: "declined" },
      );
      expect(response.statusCode).toBe(404);
      expect(response.json().error.code).toBe("suggestion_not_found");
    });

    test.each([{}, { status: "maybe" }, { status: "accepted", extra: 1 }])(
      "rejects %j",
      async (body) => {
        const response = await call(
          app,
          await account(true),
          "PATCH",
          `/api/admin/artist-suggestions/${crypto.randomUUID()}`,
          body,
        );
        expect(response.statusCode).toBe(400);
      },
    );
  });
});
