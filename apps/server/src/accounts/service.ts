import type {
  AccountView,
  ErrorCode,
  PlayerColor,
  ResetPasswordRequest,
  SignInRequest,
  SignUpRequest,
  UpdateMeRequest,
} from "@draft/api";
import { sanitizeDisplayName } from "@draft/api";
import { v7 as uuidv7 } from "uuid";
import type { Pool } from "../db/pool.ts";
import {
  claimResetToken,
  findAccountByLogin,
  findAccountByPlayerId,
  insertAccount,
  isResetUsable,
  lockGuestRooms,
  moveAbstentions,
  moveBallots,
  moveDraftEvents,
  moveDraftState,
  moveRankings,
  moveRoomOwner,
  moveSeats,
  resetPassword,
  selectRoomsWithoutPlayer,
  updateAccountProfile,
  updatePasswordHash,
} from "../db/queries/accounts.queries.ts";
import { isUniqueViolation, withTransaction } from "../db/transaction.ts";
import type { RoomEvents } from "../shared/room-events.ts";
import { fail, ok, type Result } from "../shared/result.ts";
import { hashPassword, needsRehash, verifyDecoy, verifyPassword } from "./password.ts";
import { hashResetToken, RESET_TOKEN_PATTERN } from "./reset-tokens.ts";

type AccountError = Extract<
  ErrorCode,
  "username_taken" | "email_taken" | "invalid_credentials" | "not_signed_in" | "reset_link_expired"
>;

export interface Account extends AccountView {
  playerId: string;
}

/** A sign-in. `guestRoomsError` is set when moving the guest's rooms failed: the sign-in still counts. */
export interface SignedIn extends Account {
  guestRoomsError?: unknown;
}

export interface AccountService {
  /**
   * Turns the guest `guestPlayerId` into an account, so their rooms come along.
   * A player who's already signed in gets a new player ID instead.
   */
  signUp(guestPlayerId: string, request: SignUpRequest): Promise<Result<Account, AccountError>>;
  /**
   * The account a username or email and password belong to. With the guest
   * `guestPlayerId` who was playing in this browser, their finished rooms move
   * to the account (see `keepGuestRooms`). If that move fails, the sign-in
   * still succeeds, with the failure in `guestRoomsError`, and the rooms stay
   * with the guest.
   */
  signIn(
    request: SignInRequest,
    guestPlayerId?: string | null,
  ): Promise<Result<SignedIn, AccountError>>;
  /**
   * Spends an emailed reset link and sets `password`, then signs in as
   * `signIn` does, guest rooms and all: opening the link proved the inbox,
   * which is all signing in again would prove. `reset_link_expired` for a link
   * that's malformed, unknown, used or expired.
   */
  resetPassword(
    request: ResetPasswordRequest,
    guestPlayerId?: string | null,
  ): Promise<Result<SignedIn, AccountError>>;
  getAccount(playerId: string): Promise<Account | null>;
  /** Changes the fields given: `null` clears one, and one left out stays as it is. */
  updateProfile(playerId: string, profile: UpdateMeRequest): Promise<Account | null>;
}

const toAccount = (row: {
  player_id: string;
  username: string;
  email: string;
  display_name: string | null;
  color: string | null;
  is_admin: boolean;
}): Account => ({
  playerId: row.player_id,
  username: row.username,
  email: row.email,
  // Names saved before invisible characters were refused are cleaned on the way out, so the
  // forms they pre-fill and the profile update that sends them back still validate.
  displayName: row.display_name === null ? null : sanitizeDisplayName(row.display_name) || null,
  color: row.color as PlayerColor | null,
  isAdmin: row.is_admin,
});

export interface AccountServiceOptions {
  db: Pool;
  /** Told when a lobby room's players change, so the room server pushes it. */
  events: RoomEvents;
  /** Epoch milliseconds, for when reset links expire. */
  clock?: () => number;
}

export function createAccountService({
  db,
  events,
  clock = Date.now,
}: AccountServiceOptions): AccountService {
  async function getAccount(playerId: string) {
    const [row] = await findAccountByPlayerId.run({ player_id: playerId }, db);
    return row ? toAccount(row) : null;
  }

  /**
   * Moves the guest's rooms in the lobby or finished (voting or closed) to the
   * account's player: their seat, lineup, ownership, ballots and abstentions, and their
   * player ID in everyone's ballots and in the draft's state and log. Rooms
   * mid-draft stay with the guest, because the room server holds those in
   * memory by player ID. Returns the codes of the lobby rooms that moved. A room the account is already
   * in, as a player or a voter, stays with the guest too, so nobody gets two
   * seats, two ballots, or a ballot for their own lineup. The guest's artist
   * suggestions stay with the guest. One transaction, so a failure moves nothing.
   */
  async function keepGuestRooms(guestPlayerId: string, playerId: string): Promise<string[]> {
    // A guest token whose player signed up is the account's own player.
    if (guestPlayerId === playerId || (await getAccount(guestPlayerId))) return [];
    return withTransaction(db, async (client) => {
      const locked = await lockGuestRooms.run({ guest_player_id: guestPlayerId }, client);
      const rooms = locked.length
        ? await selectRoomsWithoutPlayer.run(
            { room_ids: locked.map((room) => room.id), player_id: playerId },
            client,
          )
        : [];
      const move = { room_ids: rooms.map((room) => room.id), from: guestPlayerId, to: playerId };
      if (!move.room_ids.length) return [];
      await moveRoomOwner.run(move, client);
      await moveSeats.run(move, client);
      await moveBallots.run(move, client);
      await moveRankings.run(move, client);
      await moveAbstentions.run(move, client);
      await moveDraftState.run(move, client);
      await moveDraftEvents.run(move, client);
      return locked
        .filter((room) => room.status === "lobby" && move.room_ids.includes(room.id))
        .map((room) => room.code);
    });
  }

  /**
   * The account, once its owner has proved who they are, with the guest
   * `guestPlayerId`'s rooms moved to it. The sign-in stands even if they can't come along.
   */
  async function signedIn(account: Account, guestPlayerId?: string | null): Promise<SignedIn> {
    if (!guestPlayerId) return account;
    let movedLobbies: string[];
    try {
      movedLobbies = await keepGuestRooms(guestPlayerId, account.playerId);
    } catch (error) {
      return { ...account, guestRoomsError: error };
    }
    // After the commit, so the room server reads the new players.
    for (const code of movedLobbies) events.emit("roomChanged", code);
    return account;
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
        return ok(toAccount(row!));
      } catch (error) {
        // The unique indexes decide, so two sign-ups at once can't both take a name.
        if (isUniqueViolation(error, "accounts_username_key")) {
          return fail("username_taken");
        }
        if (isUniqueViolation(error, "accounts_email_key")) {
          return fail("email_taken");
        }
        throw error;
      }
    },

    async signIn({ login, password }, guestPlayerId) {
      const [row] = await findAccountByLogin.run({ login: login.trim() }, db);
      const valid = row
        ? await verifyPassword(password, row.password_hash)
        : await verifyDecoy(password);
      if (!row || !valid) return fail("invalid_credentials");
      // The one moment the password is in hand, so the only chance to raise its cost.
      if (needsRehash(row.password_hash)) {
        await updatePasswordHash.run(
          { player_id: row.player_id, password_hash: await hashPassword(password) },
          db,
        );
      }
      return ok(await signedIn(toAccount(row), guestPlayerId));
    },

    async resetPassword({ token, password }, guestPlayerId) {
      const tokenHash = hashResetToken(token);
      // Before hashing: a hash costs 64 MiB and a moment, and a made-up token shouldn't buy one.
      // The claim below checks again, for the same link submitted twice at once.
      const usable =
        RESET_TOKEN_PATTERN.test(token) &&
        (await isResetUsable.run({ token_hash: tokenHash, now: new Date(clock()) }, db)).length > 0;
      if (!usable) return fail("reset_link_expired");
      const passwordHash = await hashPassword(password);
      const now = new Date(clock());
      const row = await withTransaction(db, async (client) => {
        const [claimed] = await claimResetToken.run({ token_hash: tokenHash, now }, client);
        if (!claimed) return null;
        const [updated] = await resetPassword.run(
          { player_id: claimed.player_id, password_hash: passwordHash, now },
          client,
        );
        return updated ?? null;
      });
      if (!row) return fail("reset_link_expired");
      return ok(await signedIn(toAccount(row), guestPlayerId));
    },

    async updateProfile(playerId, { displayName, color }) {
      const [row] = await updateAccountProfile.run(
        {
          player_id: playerId,
          set_display_name: displayName !== undefined,
          display_name: displayName ?? null,
          set_color: color !== undefined,
          color: color ?? null,
        },
        db,
      );
      return row ? toAccount(row) : null;
    },
  };
}
