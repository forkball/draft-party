import type { Pool } from "../db/pool.ts";
import {
  countRecentResets,
  findAccountByLogin,
  insertResetToken,
  isResetUsable,
} from "../db/queries/accounts.queries.ts";
import type { Logger } from "../shared/logger.ts";
import type { SendMail } from "../shared/mail.ts";
import { resetEmail } from "./reset-email.ts";
import {
  hashResetToken,
  newResetToken,
  RESET_LIMIT_WINDOW_MS,
  RESET_TOKEN_PATTERN,
  RESET_TOKEN_TTL_MS,
  RESETS_PER_ACCOUNT,
} from "./reset-tokens.ts";

/** "Forgot your password?": the emailed links. Using one is `AccountService.resetPassword`. */
export interface PasswordResetService {
  /**
   * Emails a link to the account `login` (a username or an email) names, if
   * any, within the per-account cap. Never rejects: failures go to `log`.
   */
  request(login: string, log: Pick<Logger, "info" | "warn" | "error">): Promise<void>;
  /** Whether a link can still be used. */
  isUsable(token: string): Promise<boolean>;
}

/**
 * False for a link that's malformed, unknown, used or expired, which all read
 * the same to the player. A malformed one never reaches the database.
 */
export async function isResetLinkUsable(db: Pool, token: string, now: Date): Promise<boolean> {
  if (!RESET_TOKEN_PATTERN.test(token)) return false;
  const rows = await isResetUsable.run({ token_hash: hashResetToken(token), now }, db);
  return rows.length > 0;
}

export interface PasswordResetOptions {
  db: Pool;
  send: SendMail;
  /** The web app's origin: the link opens its reset page. */
  webUrl: string;
  clock?: () => number;
}

export function createPasswordResetService({
  db,
  send: sendMail,
  webUrl,
  clock = Date.now,
}: PasswordResetOptions): PasswordResetService {
  const linkFor = (token: string) => {
    const url = new URL("/reset-password", webUrl);
    url.searchParams.set("token", token);
    return url.href;
  };

  async function send(login: string, log: Pick<Logger, "info" | "warn" | "error">) {
    const [account] = await findAccountByLogin.run({ login: login.trim() }, db);
    if (!account) return;

    const now = clock();
    const [recent] = await countRecentResets.run(
      { player_id: account.player_id, since: new Date(now - RESET_LIMIT_WINDOW_MS) },
      db,
    );
    if ((recent?.sent ?? 0) >= RESETS_PER_ACCOUNT) {
      log.warn({ playerId: account.player_id }, "reset link limit reached, not sending another");
      return;
    }

    const { token, hash } = newResetToken();
    const [row] = await insertResetToken.run(
      {
        player_id: account.player_id,
        token_hash: hash,
        created_at: new Date(now),
        expires_at: new Date(now + RESET_TOKEN_TTL_MS),
      },
      db,
    );
    await sendMail(resetEmail(account.email, account.username, linkFor(token)), {
      idempotencyKey: `password-reset-${row!.id}`,
      log,
    });
    log.info({ playerId: account.player_id }, "sent a reset link");
  }

  return {
    request: (login, log) =>
      send(login, log).catch((error: unknown) => {
        log.error({ err: error }, "sending a reset link failed");
      }),
    isUsable: (token) => isResetLinkUsable(db, token, new Date(clock())),
  };
}
