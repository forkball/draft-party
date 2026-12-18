// A draft that runs in the browser, for the fixtures page: it plays the room
// server's part with the real rules from `@draft/game`, so the draft screen can
// be tried out before the live draft loop (#13) exists, and without an API.
import type { DraftArtists, DraftView } from "@draft/api";
import {
  apply,
  canBid,
  canSkip,
  minOpening,
  nextDeadline,
  type Action,
  type ApplyResult,
  type DraftState,
  type PlayerId,
} from "@draft/game";
import { describeUpdate, type UpdateFeedback } from "./feedback.ts";
import { artistsOf, viewOf, type Moment } from "../fixtures/draft.ts";
import type { DraftActionResult, DraftActions } from "../live/live-draft-events.ts";

/** How long the pretend server takes to answer, so pending states show. */
const LATENCY_MS = 150;

export class SandboxDraft {
  state = $state.raw<DraftState>()!;
  feedback = $state.raw<UpdateFeedback & { id: number }>();
  readonly artists: DraftArtists;
  readonly actions: DraftActions;
  private version = 1;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private botTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    moment: Moment,
    readonly you: PlayerId,
    /** Whether the other players open and bid by themselves. */
    private readonly bots: boolean,
  ) {
    this.state = moment.state;
    this.artists = artistsOf(Object.values(moment.state.artists));
    this.feedback = {
      id: 0,
      ...describeUpdate(viewOf(moment.before, you), moment.events, you, this.artists),
    };
    const act =
      (type: "setOffer" | "open" | "bid") =>
      (amount: number): Promise<DraftActionResult> =>
        new Promise((done) =>
          setTimeout(() => {
            const result = this.apply({ type, playerId: you, amount });
            done(result.ok ? { ok: true } : { ok: false, code: result.reason });
          }, LATENCY_MS),
        );
    const sit = (type: "pass" | "skip") => (): Promise<DraftActionResult> =>
      new Promise((done) =>
        setTimeout(() => {
          const result = this.apply({ type, playerId: you });
          done(result.ok ? { ok: true } : { ok: false, code: result.reason });
        }, LATENCY_MS),
      );
    this.actions = {
      setOffer: act("setOffer"),
      open: act("open"),
      bid: act("bid"),
      pass: sit("pass"),
      skip: sit("skip"),
    };
  }

  get view(): DraftView {
    return viewOf(this.state, this.you);
  }

  start() {
    this.schedule();
  }

  stop() {
    clearTimeout(this.timer);
    clearTimeout(this.botTimer);
  }

  private apply(action: Action): ApplyResult {
    const before = this.state;
    const result = apply(before, action, Date.now());
    if (!result.ok) return result;
    this.state = result.state;
    if (result.events.length > 0) {
      this.version += 1;
      this.feedback = {
        id: this.version,
        ...describeUpdate(viewOf(before, this.you), result.events, this.you, this.artists),
      };
    }
    this.schedule();
    return result;
  }

  // One timer for the next deadline, as the room server keeps, and one for the bots.
  private schedule() {
    clearTimeout(this.timer);
    clearTimeout(this.botTimer);
    const deadline = nextDeadline(this.state);
    if (deadline !== undefined) {
      this.timer = setTimeout(() => this.apply({ type: "tick" }), deadline - Date.now());
    }
    if (this.bots) this.scheduleBot();
  }

  private scheduleBot() {
    const { lot } = this.state;
    if (!lot) return;
    if (lot.phase === "opening") {
      const { openerId } = lot;
      if (openerId === this.you) return;
      // Now and then a bot doesn't want the artist, so skips show up too.
      const skip = Math.random() < 0.2 && canSkip(this.state, openerId, Date.now()) === "ok";
      const lowest = minOpening(this.state, lot);
      const budget = this.state.players[openerId]!.budget;
      const amount = Math.min(lowest + Math.floor(Math.random() * 4), budget);
      this.botTimer = setTimeout(
        () =>
          this.apply(
            skip
              ? { type: "skip", playerId: openerId }
              : { type: "open", playerId: openerId, amount },
          ),
        1500 + Math.random() * 2500,
      );
      return;
    }
    // Sometimes someone bids a little more, while the price is still sensible.
    if (Math.random() < 0.35) return;
    const amount = lot.highBid!.amount + 1 + Math.floor(Math.random() * 3);
    const bidders = this.state.order.filter(
      (id) =>
        id !== this.you &&
        amount <= this.state.players[id]!.budget / 2 &&
        canBid(this.state, id, amount, Date.now()) === "ok",
    );
    const bidder = bidders[Math.floor(Math.random() * bidders.length)];
    if (!bidder) return;
    this.botTimer = setTimeout(
      () => this.apply({ type: "bid", playerId: bidder, amount }),
      1500 + Math.random() * 5000,
    );
  }
}
