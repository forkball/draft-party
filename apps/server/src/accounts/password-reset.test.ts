import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, expect, test, vi } from "vitest";
import type { MailMessage, SendMail } from "../shared/mail.ts";
import { RoomEvents } from "../shared/room-events.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { value } from "../test/result.ts";
import { createPasswordResetService, type PasswordResetService } from "./password-reset.ts";
import { RESET_LIMIT_WINDOW_MS, RESET_TOKEN_TTL_MS, RESETS_PER_ACCOUNT } from "./reset-tokens.ts";
import { createAccountService, type AccountService } from "./service.ts";

const START = Date.parse("2026-12-18T12:00:00Z");
const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

describeWithDatabase("password resets", () => {
  const db = useTestDatabase();
  let now = START;
  const clock = () => now;
  let sent: MailMessage[] = [];
  const send: SendMail = async (message) => void sent.push(message);
  let resets: PasswordResetService;
  let accounts: AccountService;

  beforeAll(() => {
    resets = createPasswordResetService({
      db: db.pool,
      send,
      clock,
      webUrl: "https://draft.example",
    });
    accounts = createAccountService({ db: db.pool, events: new RoomEvents(), clock });
  });
  beforeEach(() => {
    sent = [];
    now = START;
  });

  let count = 0;
  async function newAccount(password = "old password") {
    const username = `reset${++count}`;
    value(
      await accounts.signUp(randomUUID(), { username, email: `${username}@example.com`, password }),
    );
    return username;
  }

  /** Asks for a link for `login`, and returns the token the email carries. */
  async function linkFor(login: string) {
    const before = sent.length;
    await resets.request(login, log);
    expect(sent).toHaveLength(before + 1);
    const link = new URL(/https:\S+/.exec(sent.at(-1)!.text)![0]);
    expect(link.origin + link.pathname).toBe("https://draft.example/reset-password");
    return link.searchParams.get("token")!;
  }

  const signIn = (login: string, password: string) => accounts.signIn({ login, password });

  test("emails a link to the account a username or an email names", async () => {
    const username = await newAccount();
    for (const login of [username.toUpperCase(), ` ${username}@EXAMPLE.com `]) {
      const token = await linkFor(login);
      expect(sent.at(-1)).toMatchObject({ to: `${username}@example.com` });
      expect(sent.at(-1)!.html).toContain(token);
      expect(await resets.isUsable(token)).toBe(true);
    }
  });

  test("sends nothing for a login no account has", async () => {
    await resets.request("nobody@example.com", log);
    expect(sent).toEqual([]);
  });

  test("sends only so many links an hour to one account", async () => {
    const username = await newAccount();
    for (let i = 0; i < RESETS_PER_ACCOUNT; i++) await linkFor(username);
    await resets.request(username, log);
    expect(sent).toHaveLength(RESETS_PER_ACCOUNT);

    now += RESET_LIMIT_WINDOW_MS + 1;
    await linkFor(username);
  });

  test("a link sets the password once and signs in", async () => {
    const username = await newAccount();
    const token = await linkFor(username);

    const account = value(await accounts.resetPassword({ token, password: "new password" }));
    expect(account.username).toBe(username);
    expect((await signIn(username, "old password")).ok).toBe(false);
    expect((await signIn(username, "new password")).ok).toBe(true);

    expect(await resets.isUsable(token)).toBe(false);
    expect(await accounts.resetPassword({ token, password: "third password" })).toEqual({
      ok: false,
      error: "reset_link_expired",
    });
  });

  test("using one link spends the others still out", async () => {
    const username = await newAccount();
    const older = await linkFor(username);
    value(
      await accounts.resetPassword({ token: await linkFor(username), password: "new password" }),
    );
    expect(await resets.isUsable(older)).toBe(false);
    expect((await accounts.resetPassword({ token: older, password: "older password" })).ok).toBe(
      false,
    );
  });

  test("a link expires after an hour", async () => {
    const username = await newAccount();
    const token = await linkFor(username);
    now += RESET_TOKEN_TTL_MS;
    expect(await resets.isUsable(token)).toBe(false);
    expect((await accounts.resetPassword({ token, password: "new password" })).ok).toBe(false);
    expect((await signIn(username, "old password")).ok).toBe(true);
  });

  test("a made-up or malformed token is just expired", async () => {
    for (const token of ["x".repeat(43), "not a token", "a".repeat(100)]) {
      expect(await resets.isUsable(token)).toBe(false);
      expect(await accounts.resetPassword({ token, password: "new password" })).toEqual({
        ok: false,
        error: "reset_link_expired",
      });
    }
  });

  test("the same link submitted twice at once sets one password", async () => {
    const username = await newAccount();
    const token = await linkFor(username);
    const results = await Promise.all(
      ["first password", "second password"].map((password) =>
        accounts.resetPassword({ token, password }),
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });
});
