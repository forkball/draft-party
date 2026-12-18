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

type ResetLog = Pick<Logger, "info" | "warn" | "error">;

/** What a request came to, for tests and the log. Whoever asked is told the same either way. */
type ResetRequestOutcome = "sent" | "unknown" | "limited";

/** "Forgot your password?": the emailed links. Using one is `AccountService.resetPassword`. */
export interface PasswordResetService {
  /**
   * Emails a link to the account `login` (a username or an email) names, if
   * any. Starts the request and returns at once: a reply that waited would
   * take longer for a real account than a made-up one, and so tell anyone
   * which addresses have accounts. Failures go to `log`.
   */
  queue(login: string, log: ResetLog): void;
  /** `queue`'s work, awaited. Exported for tests. */
  request(login: string, log: ResetLog): Promise<ResetRequestOutcome>;
  /** Whether a link can still be used: false whether it's malformed, unknown, used or expired. */
  isUsable(token: string): Promise<boolean>;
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
  send,
  webUrl,
  clock = Date.now,
}: PasswordResetOptions): PasswordResetService {
  const linkFor = (token: string) => {
    const url = new URL("/reset-password", webUrl);
    url.searchParams.set("token", token);
    return url.href;
  };

  async function request(login: string, log: ResetLog): Promise<ResetRequestOutcome> {
    const [account] = await findAccountByLogin.run({ login: login.trim() }, db);
    if (!account) return "unknown";

    const now = clock();
    const [recent] = await countRecentResets.run(
      { player_id: account.player_id, since: new Date(now - RESET_LIMIT_WINDOW_MS) },
      db,
    );
    if ((recent?.sent ?? 0) >= RESETS_PER_ACCOUNT) {
      log.warn({ playerId: account.player_id }, "reset link limit reached, not sending another");
      return "limited";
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
    await send(resetEmail(account.email, account.username, linkFor(token)), {
      idempotencyKey: `password-reset-${row!.id}`,
      log,
    });
    log.info({ playerId: account.player_id }, "sent a reset link");
    return "sent";
  }

  return {
    request,

    queue(login, log) {
      request(login, log).catch((error: unknown) => {
        log.error({ err: error }, "sending a reset link failed");
      });
    },

    async isUsable(token) {
      if (!RESET_TOKEN_PATTERN.test(token)) return false;
      const rows = await isResetUsable.run(
        { token_hash: hashResetToken(token), now: new Date(clock()) },
        db,
      );
      return rows.length > 0;
    },
  };
}
