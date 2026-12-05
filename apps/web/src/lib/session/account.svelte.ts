import type { AccountView, MeResponse, UpdateMeRequest } from "@draft/api";
import { account as accountApi, renewGuestToken, setAccountToken } from "../api/endpoints.ts";
import { saveDisplayName } from "./display-name.ts";
import { savePlayerColor } from "./player-color.ts";

/**
 * Who this browser is: a guest, or a signed-in account. Loaded once in the
 * browser, and kept up to date when the player signs in or out, or renames.
 */
class AccountState {
  /** Null until it has loaded, or if it couldn't. */
  me = $state<MeResponse | null>(null);
  loaded = $state(false);
  #loading: Promise<void> | undefined;

  get account(): AccountView | null {
    return this.me?.account ?? null;
  }

  /** Loads it the first time it's called; later calls wait for the same load. */
  load(): Promise<void> {
    this.#loading ??= this.#fetch();
    return this.#loading;
  }

  async #fetch() {
    try {
      this.#set(await accountApi().me());
    } catch {
      // The header just doesn't show the account. Pages that need it say so.
    } finally {
      this.loaded = true;
    }
  }

  #set(me: MeResponse) {
    this.me = me;
    // The room forms pre-fill from the remembered name and color, so an account's go there too.
    if (me.account?.displayName) saveDisplayName(me.account.displayName);
    if (me.account?.color) savePlayerColor(me.account.color);
  }

  /** After signing up or in: this browser is now the account. */
  signedIn(token: string, me: MeResponse) {
    setAccountToken(token);
    this.#set(me);
    this.loaded = true;
  }

  /** Changes the account's name or color: `null` clears one. */
  async updateProfile(profile: UpdateMeRequest) {
    this.#set(await accountApi().update(profile));
  }

  /** Forgets the account token, and carries on as a new guest. */
  async signOut() {
    await renewGuestToken();
    this.#loading = this.#fetch();
    await this.#loading;
  }
}

export const accountState = new AccountState();
