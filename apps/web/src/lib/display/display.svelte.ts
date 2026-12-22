import type { RoomView } from "@draft/api";
import type { LiveRoom } from "#lib/live/live-room.svelte.ts";
import type { SamplePlayer } from "#lib/samples/player.svelte.ts";

/** What a shared display shows, from what the room server last said. */
export type DisplayStage =
  | "connecting"
  | "lobby"
  | "draft"
  | "voting"
  /** The room is drafting without a shared display. */
  | "no_display"
  | "deleted"
  | "failed";

/** A bid on the current lot, the opening offer included. */
export interface DisplayBid {
  playerId: string;
  amount: number;
}

/** What the display's state reaches out to, so tests can pass fakes. */
export interface DisplayPageDeps {
  /** A room's live connection as a shared display, not yet connected. */
  openDisplay: (code: string) => LiveRoom;
  /** The room as this browser's player sees it, to know whether they host it from here. */
  getRoom: (code: string) => Promise<RoomView>;
  /** What plays each artist while the sound is on. */
  player: SamplePlayer;
}

/**
 * One shared display's state: the room and its draft from the room server, the bids on the
 * lot up for auction, and whether the sound is on. Call `start()`, and the function it returns
 * to stop.
 */
export class DisplayPage {
  live = $state<LiveRoom>();
  /**
   * Whether the display plays each artist. On from the start, since a host who starts the draft
   * from here has pressed something, which is all browsers ask before a page plays sound (see
   * `pressed`). A display nobody has touched turns it off when the browser refuses, for someone to press.
   */
  sound = $state(true);
  /** The current lot's bids, newest first. Cleared when the next artist comes up. */
  bids = $state.raw<DisplayBid[]>([]);
  /**
   * This browser owns the room without a seat, so it hosts from here: it starts the draft,
   * changes the settings and can delete the room.
   */
  hosting = $state(false);

  readonly room = $derived(this.live?.room);
  readonly draft = $derived(this.live?.draft);
  readonly stage: DisplayStage = $derived.by(() => {
    const { live, room } = this;
    if (live?.deleted) return "deleted";
    if (live?.status === "failed") return "failed";
    if (!room) return "connecting";
    if (room.status === "lobby") return "lobby";
    if (room.status !== "drafting") return "voting";
    if (!room.settings.display) return "no_display";
    return this.draft ? "draft" : "connecting";
  });

  private lotArtist: string | undefined;

  constructor(
    readonly code: string,
    private readonly deps: DisplayPageDeps,
  ) {}

  start(): () => void {
    return $effect.root(() => {
      const live = this.deps.openDisplay(this.code);
      this.live = live;
      const close = live.connect();
      this.deps.getRoom(this.code).then(
        ({ you }) => (this.hosting = !!you?.isOwner && !you.joined),
        // Without it, the display still shows the room: only the host's controls are missing.
        () => {},
      );

      $effect(() => this.track(this.draft?.view.lot));
      $effect(() => {
        if (!this.sound || !this.deps.player.error?.blocked) return;
        this.sound = false;
        // The button asks now: the player's own message points at a play button the display hasn't got.
        this.deps.player.error = null;
      });

      return () => {
        close();
        this.live = undefined;
      };
    });
  }

  /** Any press on the page: it lets the artists play on their own from then on. */
  pressed(): void {
    this.deps.player.unlock();
  }

  toggleSound(): void {
    this.sound = !this.sound;
    if (!this.sound) this.deps.player.stop();
  }

  /** Adds the lot's high bid to its bids when it's new, and starts over for a new artist. */
  private track(lot: { artistId: string; highBid?: DisplayBid } | null | undefined) {
    if (!lot) return;
    let bids = lot.artistId === this.lotArtist ? this.bids : [];
    this.lotArtist = lot.artistId;
    const high = lot.highBid;
    const last = bids[0];
    if (high && (last?.playerId !== high.playerId || last.amount !== high.amount)) {
      bids = [{ playerId: high.playerId, amount: high.amount }, ...bids];
    }
    if (bids !== this.bids) this.bids = bids;
  }
}
