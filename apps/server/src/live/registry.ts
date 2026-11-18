import type { DraftArtists, DraftSnapshot } from "@draft/api";
import type { DraftState, PlayerId } from "@draft/game";
import { toDraftArtists, toDraftView } from "./view.ts";

/**
 * A draft that's running, held in memory by the one API machine. It holds the
 * latest saved state and its version.
 */
export class LiveRoom {
  /** Fixed for the whole draft, so it's worked out once. */
  readonly artists: DraftArtists;

  constructor(
    readonly code: string,
    public state: DraftState,
    public version: number,
  ) {
    this.artists = toDraftArtists(state);
  }

  /** Everything `viewerId` needs to show the draft from scratch. */
  snapshot(viewerId: PlayerId, serverNow: number): DraftSnapshot {
    return {
      version: this.version,
      view: toDraftView(this.code, this.state, viewerId),
      artists: this.artists,
      serverNow,
    };
  }
}

/** The running drafts, by room code. */
export type LiveRooms = Map<string, LiveRoom>;
