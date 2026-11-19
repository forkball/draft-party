import type { AccountView, ErrorCode, SignInRequest, SignUpRequest } from "@draft/api";
import { v7 as uuidv7 } from "uuid";
import type { Pool } from "../db/pool.ts";
import {
  findAccountByLogin,
  findAccountByPlayerId,
  insertAccount,
  updateDisplayName,
  updatePasswordHash,
} from "../db/queries/accounts.queries.ts";
import { isUniqueViolation } from "../db/transaction.ts";
import type { Result } from "../rooms/service.ts";
import { hashPassword, needsRehash, verifyDecoy, verifyPassword } from "./password.ts";

export type AccountError = Extract<
  ErrorCode,
  "username_taken" | "email_taken" | "invalid_credentials" | "not_signed_in"
>;

export const ACCOUNT_ERROR_MESSAGES: Record<AccountError, string> = {
  username_taken: "That username is already taken",
  email_taken: "An account with that email already exists",
  invalid_credentials: "Wrong username, email or password",
  not_signed_in: "Sign in to do that",
};

export interface Account extends AccountView {
  playerId: string;
}

export interface AccountService {
  /**
   * Turns the guest `guestPlayerId` into an account, so their rooms come along.
   * A player who's already signed in gets a new player ID instead.
   */
  signUp(guestPlayerId: string, request: SignUpRequest): Promise<Result<Account, AccountError>>;
  /** The account a username or email and password belong to. */
  signIn(request: SignInRequest): Promise<Result<Account, AccountError>>;
  getAccount(playerId: string): Promise<Account | null>;
  setDisplayName(playerId: string, displayName: string | null): Promise<Account | null>;
}

const toAccount = (row: {
  player_id: string;
  username: string;
  email: string;
  display_name: string | null;
  is_admin: boolean;
}): Account => ({
  playerId: row.player_id,
  username: row.username,
  email: row.email,
  displayName: row.display_name,
  isAdmin: row.is_admin,
});

export function createAccountService({ db }: { db: Pool }): AccountService {
  async function getAccount(playerId: string) {
    const [row] = await findAccountByPlayerId.run({ player_id: playerId }, db);
    return row ? toAccount(row) : null;
  }

  return {
    getAccount,

    async signUp(guestPlayerId, { username, email, password }) {
      const playerId = (await getAccount(guestPlayerId)) ? uuidv7() : guestPlayerId;
      const passwordHash = await hashPassword(password);
      try {
        const [row] = await insertAccount.run(
          { player_id: playerId, username, email, password_hash: passwordHash },
          db,
        );
        return { ok: true, value: toAccount(row!) };
      } catch (error) {
        // The unique indexes decide, so two sign-ups at once can't both take a name.
        if (isUniqueViolation(error, "accounts_username_key")) {
          return { ok: false, error: "username_taken" };
        }
        if (isUniqueViolation(error, "accounts_email_key")) {
          return { ok: false, error: "email_taken" };
        }
        throw error;
      }
    },

    async signIn({ login, password }) {
      const [row] = await findAccountByLogin.run({ login: login.trim() }, db);
      const valid = row
        ? await verifyPassword(password, row.password_hash)
        : await verifyDecoy(password);
      if (!row || !valid) return { ok: false, error: "invalid_credentials" };
      // The one moment the password is in hand, so the only chance to raise its cost.
      if (needsRehash(row.password_hash)) {
        await updatePasswordHash.run(
          { player_id: row.player_id, password_hash: await hashPassword(password) },
          db,
        );
      }
      return { ok: true, value: toAccount(row) };
    },

    async setDisplayName(playerId, displayName) {
      const [row] = await updateDisplayName.run(
        { player_id: playerId, display_name: displayName },
        db,
      );
      return row ? toAccount(row) : null;
    },
  };
}
