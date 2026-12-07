import type { RoomView } from "@draft/api";
import { ApiError } from "#lib/api/client.ts";
import type { LiveRoom } from "#lib/draft/live-room.svelte.ts";

/** Until the live connection is up (or if it can't be), the page asks for the room this often. */
export const REFRESH_MS = 3000;
/** How long the "draft is over" card shows before the page moves on to voting. */
export const TO_VOTING_DELAY_MS = 3000;

/** What the room page's state reaches out to, so tests can pass fakes. */
export interface RoomPageDeps {
  getRoom: (code: string) => Promise<RoomView>;
  openLive: (code: string) => Promise<LiveRoom>;
  /** Moves on to the voting page. */
  toVoting: () => void;
}

/**
 * One room page's state: the room fetched over HTTP, and the live connection once
 * this browser's player has joined. Call `start()`, and the function it returns to stop.
 */
export class RoomPage {
  /** The room as the HTTP API last gave it. */
  fetched = $state<RoomView>();
  /** Why the room can't be shown. */
  error = $state<unknown>();
  /** The live connection, once it's open. */
  live = $state<LiveRoom>();

  // The live connection's room is the freshest, once it has one. Its broadcasts
  // leave out `you`, so that comes from the HTTP room when they do.
  readonly room = $derived(
    this.live?.room
      ? { ...this.live.room, you: this.live.room.you ?? this.fetched?.you }
      : this.fetched,
  );
  readonly joined = $derived(!!this.room?.you?.joined);
  readonly isOwner = $derived(!!this.room?.you?.isOwner);
  readonly draft = $derived(this.live?.draft);
  // Whether to connect: decided by the HTTP room, so the connection can't close itself.
  readonly connect = $derived(!!this.fetched?.you?.joined);
  readonly finished = $derived(this.draft?.view.phase === "complete");

  constructor(
    readonly code: string,
    private readonly deps: RoomPageDeps,
  ) {}

  /** Loads the room, polls it until the live connection is up, and connects once joined. */
  start(): () => void {
    return $effect.root(() => {
      void this.refresh();
      const timer = setInterval(this.poll, REFRESH_MS);
      document.addEventListener("visibilitychange", this.poll);

      // Players get the live connection: lobby updates, presence, the start, and the draft.
      $effect(() => {
        if (!this.connect) return;
        let close: (() => void) | undefined;
        let cancelled = false;
        this.deps
          .openLive(this.code)
          .then((opened) => {
            if (cancelled) return;
            this.live = opened;
            close = opened.connect();
          })
          // Without it, the page keeps polling, and the draft waits for a reload.
          .catch(() => {});
        return () => {
          cancelled = true;
          close?.();
          this.live = undefined;
        };
      });

      // When the draft ends in front of you, a beat to see the last result, then on to voting.
      $effect(() => {
        if (!this.finished) return;
        const toVoting = setTimeout(this.deps.toVoting, TO_VOTING_DELAY_MS);
        return () => clearTimeout(toVoting);
      });

      return () => {
        clearInterval(timer);
        document.removeEventListener("visibilitychange", this.poll);
      };
    });
  }

  /** Takes a room the page got from an HTTP call of its own, like joining. */
  received(room: RoomView) {
    this.fetched = room;
  }

  async refresh() {
    try {
      this.fetched = await this.deps.getRoom(this.code);
      this.error = undefined;
    } catch (e) {
      // Keep showing the last room through a blip, unless the room is gone.
      if (!this.fetched || (e instanceof ApiError && e.code === "room_not_found")) this.error = e;
    }
  }

  private poll = () => {
    if (!document.hidden && this.live?.status !== "live") void this.refresh();
  };
}
