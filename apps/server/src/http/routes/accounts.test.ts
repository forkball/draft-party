import type { AuthResponse, HistoryResponse, MeResponse, RoomView } from "@draft/api";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { MailMessage } from "../../shared/mail.ts";
import { describeWithDatabase, useTestDatabase, withFailingWrites } from "../../test/database.ts";
import {
  buildTestApp,
  call,
  createRoom,
  join,
  newGuest,
  signUp as signUpAs,
  type TestGuest,
} from "../../test/http.ts";

describeWithDatabase("account routes", () => {
  const db = useTestDatabase();
  let app: FastifyInstance;
  /** Every email the API sent. */
  const mail: MailMessage[] = [];

  beforeAll(() => {
    app = buildTestApp(db.url, {}, { sendMail: async (message) => void mail.push(message) });
  });
  afterAll(() => app.close());

  let count = 0;
  /** A username and email no other test uses. */
  const fresh = () => {
    count++;
    return { username: `player${count}`, email: `player${count}@example.com` };
  };
  const PASSWORD = "correct horse";

  /** Signs `guest` up, and returns the account token and `me`. */
  const signUp = (guest: TestGuest, body: object = { ...fresh(), password: PASSWORD }) =>
    signUpAs(app, guest, body);

  /** Signs in from a new IP, so per-IP limits don't carry between tests. */
  let ip = 0;
  const signIn = (login: string, password: string, token?: string) =>
    app.inject({
      method: "POST",
      url: "/api/auth/sign-in",
      remoteAddress: `10.9.${Math.floor(++ip / 250)}.${ip % 250}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      payload: { login, password },
    });

  /** A room `owner` created and `other` joined, as if its draft had just finished. */
  async function finishedRoom(owner: TestGuest, other: TestGuest) {
    const { code } = await createRoom(app, owner, { displayName: "Ana" });
    await join(app, other, code, "Ben");
    await db.pool.query(
      `update rooms set status = 'voting', draft_completed_at = now(),
         voting_closes_at = now() + interval '1 day'
       where code = $1`,
      [code],
    );
    return code;
  }

  const roomCodes = async (guest: TestGuest) =>
    (await call(app, guest, "GET", "/api/me/rooms")).json<{ code: string }[]>().map((r) => r.code);

  /** `guest`, calling with an account token instead. */
  const asAccount = (guest: TestGuest, token: string): TestGuest => ({ ...guest, token });

  describe("POST /api/auth/sign-up", () => {
    test("turns the guest into an account, keeping their rooms", async () => {
      const guest = await newGuest(app);
      const room = await createRoom(app, guest, { displayName: "Ana" });

      const { token, me } = await signUp(guest, {
        username: " Ana.B ",
        email: " Ana@Example.com ",
        password: PASSWORD,
      });
      expect(me).toEqual({
        playerId: guest.playerId,
        account: {
          username: "Ana.B",
          email: "ana@example.com",
          displayName: null,
          color: null,
          isAdmin: false,
        },
      });

      const rooms = await call(app, asAccount(guest, token), "GET", "/api/me/rooms");
      expect(rooms.json<{ code: string }[]>().map((r) => r.code)).toEqual([room.code]);
      const view = await call(app, asAccount(guest, token), "GET", `/api/rooms/${room.code}`);
      expect(view.json<RoomView>().you).toEqual({
        playerId: guest.playerId,
        joined: true,
        isOwner: true,
      });
    });

    test("stores a scrypt hash, never the password", async () => {
      const { me } = await signUp(await newGuest(app));
      const { rows } = await db.pool.query<{ password_hash: string }>(
        "select password_hash from accounts where player_id = $1",
        [me.playerId],
      );
      expect(rows[0]!.password_hash).toMatch(/^scrypt\$N=\d+,r=8,p=1\$/);
      expect(rows[0]!.password_hash).not.toContain(PASSWORD);
    });

    test("says which of the username or email is taken, ignoring case", async () => {
      const taken = fresh();
      await signUp(await newGuest(app), { ...taken, password: PASSWORD });

      const sameName = await call(app, await newGuest(app), "POST", "/api/auth/sign-up", {
        ...fresh(),
        username: taken.username.toUpperCase(),
        password: PASSWORD,
      });
      expect(sameName.statusCode).toBe(409);
      expect(sameName.json().error.code).toBe("username_taken");

      const sameEmail = await call(app, await newGuest(app), "POST", "/api/auth/sign-up", {
        ...fresh(),
        email: taken.email.toUpperCase(),
        password: PASSWORD,
      });
      expect(sameEmail.statusCode).toBe(409);
      expect(sameEmail.json().error.code).toBe("email_taken");
    });

    test("a signed-in player signing up again gets a separate account", async () => {
      const guest = await newGuest(app);
      const { token } = await signUp(guest);
      const { me } = await signUp(asAccount(guest, token));
      expect(me.playerId).not.toBe(guest.playerId);
    });

    test.each([
      { change: { username: "ab" }, field: "username" },
      { change: { username: "x".repeat(17) }, field: "username" },
      { change: { username: "ana@home" }, field: "username" },
      { change: { username: "ana b" }, field: "username" },
      { change: { email: "not-an-email" }, field: "email" },
      { change: { password: "short" }, field: "password" },
      { change: { extra: true }, field: "extra" },
    ])("rejects $change, naming $field", async ({ change, field }) => {
      const body = { ...fresh(), password: PASSWORD, ...change };
      const response = await call(app, await newGuest(app), "POST", "/api/auth/sign-up", body);
      expect(response.statusCode).toBe(400);
      expect(response.json().error.message).toContain(field);
    });

    test("needs a guest token", async () => {
      const response = await call(app, null, "POST", "/api/auth/sign-up", {
        ...fresh(),
        password: PASSWORD,
      });
      expect(response.statusCode).toBe(401);
    });
  });

  describe("POST /api/auth/sign-in", () => {
    test("signs in with the username or the email, ignoring case", async () => {
      const names = fresh();
      const { me } = await signUp(await newGuest(app), { ...names, password: PASSWORD });

      for (const login of [names.username.toUpperCase(), ` ${names.email.toUpperCase()} `]) {
        const response = await signIn(login, PASSWORD);
        expect(response.statusCode).toBe(200);
        const body = response.json<AuthResponse>();
        expect(body.me).toEqual(me);

        const asThem = await app.inject({
          url: "/api/me",
          headers: { authorization: `Bearer ${body.token}` },
        });
        expect(asThem.json<MeResponse>().account?.username).toBe(names.username);
      }
    });

    test("keeps the finished rooms of the guest whose token comes along", async () => {
      const names = fresh();
      const { me } = await signUp(await newGuest(app), { ...names, password: PASSWORD });
      const guest = await newGuest(app);
      const code = await finishedRoom(guest, await newGuest(app));

      const response = await signIn(names.username, PASSWORD, guest.token);
      expect(response.statusCode).toBe(200);
      const body = response.json<AuthResponse>();
      expect(body.me).toEqual(me);

      const account = asAccount(guest, body.token);
      expect(await roomCodes(account)).toEqual([code]);
      const view = await call(app, account, "GET", `/api/rooms/${code}`);
      expect(view.json<RoomView>().you).toEqual({
        playerId: me.playerId,
        joined: true,
        isOwner: true,
      });
      expect(await roomCodes(guest)).toEqual([]);
    });

    test("still signs in when the rooms can't move, and says so", async () => {
      const names = fresh();
      const { me } = await signUp(await newGuest(app), { ...names, password: PASSWORD });
      const guest = await newGuest(app);
      const code = await finishedRoom(guest, await newGuest(app));
      await withFailingWrites(db.pool, { table: "room_players", on: "update" }, async () => {
        const response = await signIn(names.username, PASSWORD, guest.token);
        expect(response.statusCode).toBe(200);
        const body = response.json<AuthResponse>();
        expect(body.me).toEqual(me);
        expect(body.guestRoomsMoved).toBe(false);
      });
      expect(await roomCodes(guest)).toEqual([code]);
    });

    test("signs in, moving nothing, with a bad token or another account's", async () => {
      const names = fresh();
      await signUp(await newGuest(app), { ...names, password: PASSWORD });
      const other = await newGuest(app);
      const otherAccount = asAccount(other, (await signUp(other)).token);
      const code = await finishedRoom(other, await newGuest(app));

      expect((await signIn(names.username, PASSWORD, "not-a-token")).statusCode).toBe(200);
      const response = await signIn(names.email, PASSWORD, otherAccount.token);
      expect(response.statusCode).toBe(200);
      const account = asAccount(other, response.json<AuthResponse>().token);
      expect(await roomCodes(account)).toEqual([]);
      expect(await roomCodes(otherAccount)).toEqual([code]);
    });

    test("gives the same 400 for a wrong password and an unknown account", async () => {
      const names = fresh();
      await signUp(await newGuest(app), { ...names, password: PASSWORD });

      const wrongPassword = await signIn(names.username, `${PASSWORD}!`);
      const unknownAccount = await signIn("nobody-here", PASSWORD);
      for (const response of [wrongPassword, unknownAccount]) {
        // Not 401, which the web app reads as its own token being rejected.
        expect(response.statusCode).toBe(400);
        expect(response.json().error).toEqual({
          code: "invalid_credentials",
          message: "Wrong username, email or password",
        });
      }
    });

    test("raises an old hash to the current cost when its owner signs in", async () => {
      const names = fresh();
      const { me } = await signUp(await newGuest(app), { ...names, password: PASSWORD });
      const hashOf = async () =>
        (
          await db.pool.query<{ password_hash: string }>(
            "select password_hash from accounts where player_id = $1",
            [me.playerId],
          )
        ).rows[0]!.password_hash;
      // As if it had been made when the cost was lower. It no longer verifies,
      // so swap in a real hash made at N=512.
      const { scryptSync, randomBytes } = await import("node:crypto");
      const salt = randomBytes(16);
      const key = scryptSync(PASSWORD, salt, 64, { N: 512, r: 8, p: 1 });
      await db.pool.query("update accounts set password_hash = $2 where player_id = $1", [
        me.playerId,
        `scrypt$N=512,r=8,p=1$${salt.toString("hex")}$${key.toString("hex")}`,
      ]);

      expect((await signIn(names.username, PASSWORD)).statusCode).toBe(200);
      expect(await hashOf()).toMatch(/^scrypt\$N=1024,/);
    });

    test("slows down guessing one account's password, from any IP", async () => {
      const names = fresh();
      await signUp(await newGuest(app), { ...names, password: PASSWORD });

      const statuses = [];
      for (let i = 0; i < 11; i++)
        statuses.push((await signIn(names.username, `${PASSWORD}${i}`)).statusCode);
      expect(statuses).toEqual([...Array<number>(10).fill(400), 429]);
      // Even the right password waits.
      expect((await signIn(names.email, PASSWORD)).statusCode).toBe(200);
      expect((await signIn(names.username.toUpperCase(), PASSWORD)).statusCode).toBe(429);
    });
  });

  describe("GET /api/me", () => {
    test("returns the account to an account token, and not to a guest token", async () => {
      const guest = await newGuest(app);
      const names = fresh();
      const { token } = await signUp(guest, { ...names, password: PASSWORD });

      const signedIn = await call(app, asAccount(guest, token), "GET", "/api/me");
      expect(signedIn.json<MeResponse>()).toEqual({
        playerId: guest.playerId,
        account: { ...names, displayName: null, color: null, isAdmin: false },
      });
      const asGuest = await call(app, guest, "GET", "/api/me");
      expect(asGuest.json<MeResponse>().account).toBeNull();
    });
  });

  describe("PATCH /api/me", () => {
    test("sets and clears the display name", async () => {
      const guest = await newGuest(app);
      const me = asAccount(guest, (await signUp(guest)).token);

      const set = await call(app, me, "PATCH", "/api/me", { displayName: "  Ana " });
      expect(set.statusCode).toBe(200);
      expect(set.json<MeResponse>().account?.displayName).toBe("Ana");

      const cleared = await call(app, me, "PATCH", "/api/me", { displayName: null });
      expect(cleared.json<MeResponse>().account?.displayName).toBeNull();
    });

    test("sets and clears the color, leaving the display name as it is", async () => {
      const guest = await newGuest(app);
      const me = asAccount(guest, (await signUp(guest)).token);
      await call(app, me, "PATCH", "/api/me", { displayName: "Ana" });

      const set = await call(app, me, "PATCH", "/api/me", { color: "green" });
      expect(set.json<MeResponse>().account).toMatchObject({ displayName: "Ana", color: "green" });
      // Setting the name leaves the color.
      const renamed = await call(app, me, "PATCH", "/api/me", { displayName: "Ana B" });
      expect(renamed.json<MeResponse>().account).toMatchObject({
        displayName: "Ana B",
        color: "green",
      });
      expect((await call(app, me, "GET", "/api/me")).json<MeResponse>().account?.color).toBe(
        "green",
      );

      const cleared = await call(app, me, "PATCH", "/api/me", { color: null });
      expect(cleared.json<MeResponse>().account).toMatchObject({
        displayName: "Ana B",
        color: null,
      });
    });

    test.each([{}, { displayName: "" }, { displayName: "x".repeat(13) }, { color: "beige" }])(
      "rejects %j",
      async (body) => {
        const guest = await newGuest(app);
        const me = asAccount(guest, (await signUp(guest)).token);
        expect((await call(app, me, "PATCH", "/api/me", body)).statusCode).toBe(400);
      },
    );

    test("returns 403 for a guest", async () => {
      const response = await call(app, await newGuest(app), "PATCH", "/api/me", {
        displayName: "Ana",
      });
      expect(response.statusCode).toBe(403);
      expect(response.json().error.code).toBe("not_signed_in");
    });
  });

  describe("GET /api/me/history", () => {
    test("returns the account's history, empty before any draft finishes", async () => {
      const guest = await newGuest(app);
      const me = asAccount(guest, (await signUp(guest)).token);
      await createRoom(app, me, { displayName: "Ana" });

      const response = await call(app, me, "GET", "/api/me/history");
      expect(response.statusCode).toBe(200);
      expect(response.json<HistoryResponse>()).toEqual({
        totals: { drafts: 0, wins: 0 },
        rooms: [],
      });
    });

    test("returns 403 for a guest", async () => {
      const response = await call(app, await newGuest(app), "GET", "/api/me/history");
      expect(response.statusCode).toBe(403);
      expect(response.json().error.code).toBe("not_signed_in");
    });
  });
  describe("forgotten passwords", () => {
    const post = (url: string, payload: object, token?: string) =>
      app.inject({
        method: "POST",
        url,
        remoteAddress: `10.8.${Math.floor(++ip / 250)}.${ip % 250}`,
        headers: token ? { authorization: `Bearer ${token}` } : {},
        payload,
      });

    /** Asks for a link for `login`, and returns the token its email carries. */
    async function emailedToken(login: string) {
      const before = mail.length;
      expect((await post("/api/auth/forgot-password", { login })).statusCode).toBe(202);
      await vi.waitFor(() => expect(mail.length).toBe(before + 1));
      return new URL(/https?:\S+/.exec(mail.at(-1)!.text)![0]).searchParams.get("token")!;
    }

    test("answers the same whether or not the account exists", async () => {
      const before = mail.length;
      const response = await post("/api/auth/forgot-password", { login: "nobody@example.com" });
      expect(response.statusCode).toBe(202);
      expect(response.body).toBe("");
      expect(mail.length).toBe(before);
    });

    test("a link checks out, then resets the password and signs in, bringing the guest's rooms", async () => {
      const names = fresh();
      const { me } = await signUp(await newGuest(app), { ...names, password: PASSWORD });
      const token = await emailedToken(names.email);
      expect(mail.at(-1)!.to).toBe(names.email);

      expect((await post("/api/auth/reset-password/check", { token })).statusCode).toBe(204);

      const guest = await newGuest(app);
      const code = await finishedRoom(guest, await newGuest(app));
      const response = await post(
        "/api/auth/reset-password",
        { token, password: "a new password" },
        guest.token,
      );
      expect(response.statusCode).toBe(200);
      const body = response.json<AuthResponse>();
      expect(body.me).toEqual(me);
      expect(await roomCodes(asAccount(guest, body.token))).toContain(code);

      expect((await signIn(names.username, "a new password")).statusCode).toBe(200);
      expect((await signIn(names.username, PASSWORD)).statusCode).toBe(400);
    });

    test("a used or made-up link is expired", async () => {
      const names = fresh();
      await signUp(await newGuest(app), { ...names, password: PASSWORD });
      const token = await emailedToken(names.username);
      await post("/api/auth/reset-password", { token, password: "a new password" });

      for (const bad of [token, "made-up"]) {
        const check = await post("/api/auth/reset-password/check", { token: bad });
        expect(check.statusCode).toBe(410);
        expect(check.json()).toMatchObject({ error: { code: "reset_link_expired" } });
        const reset = await post("/api/auth/reset-password", {
          token: bad,
          password: "another one",
        });
        expect(reset.statusCode).toBe(410);
      }
    });

    test("a new password has to be long enough", async () => {
      const names = fresh();
      await signUp(await newGuest(app), { ...names, password: PASSWORD });
      const token = await emailedToken(names.username);
      const response = await post("/api/auth/reset-password", { token, password: "short" });
      expect(response.statusCode).toBe(400);
      expect((await post("/api/auth/reset-password/check", { token })).statusCode).toBe(204);
    });
  });
});
