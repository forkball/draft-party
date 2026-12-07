import type {
  AccountView,
  ErrorCode,
  PlayerColor,
  SignInRequest,
  SignUpRequest,
  UpdateMeRequest,
} from "@draft/api";
import { sanitizeDisplayName } from "@draft/api";
import { v7 as uuidv7 } from "uuid";
import type { Pool } from "../db/pool.ts";
import {
  findAccountByLogin,
  findAccountByPlayerId,
  insertAccount,
  lockGuestRooms,
  moveAbstentions,
  moveBallots,
  moveDraftEvents,
  moveDraftState,
  moveRankings,
  moveRoomOwner,
  moveSeats,
  selectRoomsWithoutPlayer,
  updateAccountProfile,
  updatePasswordHash,
} from "../db/queries/accounts.queries.ts";
import { isUniqueViolation, withTransaction } from "../db/transaction.ts";
import type { RoomEvents } from "../rooms/events.ts";
import type { Result } from "../shared/result.ts";
import { hashPassword, needsRehash, verifyDecoy, verifyPassword } from "./password.ts";

export type AccountError = Extract<
  ErrorCode,
  "username_taken" | "email_taken" | "invalid_credentials" | "not_signed_in"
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
}

export function createAccountService({ db, events }: AccountServiceOptions): AccountService {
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

    async signIn({ login, password }, guestPlayerId) {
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
      const account = toAccount(row);
      if (!guestPlayerId) return { ok: true, value: account };
      // The password was right, so the sign-in stands even if the rooms can't come along.
      let movedLobbies: string[];
      try {
        movedLobbies = await keepGuestRooms(guestPlayerId, row.player_id);
      } catch (error) {
        return { ok: true, value: { ...account, guestRoomsError: error } };
      }
      // After the commit, so the room server reads the new players.
      for (const code of movedLobbies) events.emit("roomChanged", code);
      return { ok: true, value: account };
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
