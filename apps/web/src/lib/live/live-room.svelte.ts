import { SvelteSet } from "svelte/reactivity";
import type {
  DraftArtists,
  DraftSnapshot,
  DraftUpdatePayload,
  DraftView,
  RoomView,
  SocketErrorCode,
} from "@draft/api";
import { serverOffset } from "./clock.ts";
import { RoomSocketError } from "./errors.ts";
import { describeUpdate, type UpdateFeedback } from "../draft/feedback.ts";
import { socketDraftActions, type DraftActions, type RoomSocket } from "./live-draft-events.ts";

export type ConnectionStatus = "connecting" | "live" | "reconnecting" | "failed";

/** The draft as this client knows it: the latest view, and the artists from the snapshot. */
export interface LiveDraft {
  version: number;
  view: DraftView;
  artists: DraftArtists;
}

/**
 * One room's live connection: joins the room on every connect, and keeps the
 * latest room, draft snapshot, presence and clock offset as reactive state. A shared
 * display joins as one (`room:display`) rather than as a player, and sees the draft as
 * nobody in particular does.
 */
export class LiveRoom {
  status = $state<ConnectionStatus>("connecting");
  /** Why connecting or joining failed, when `status` is `failed`. */
  failure = $state<SocketErrorCode | "unauthorized">();
  room = $state.raw<RoomView>();
  /** The owner deleted the room. Nothing more will come. */
  deleted = $state(false);
  draft = $state.raw<LiveDraft>();
  /** How far the server's clock is ahead of this device's. */
  serverOffset = $state(0);
  /** Who's connected. Unknown until the first join. */
  online = $state.raw<ReadonlySet<string>>();
  /** What the latest draft update meant for this player. */
  feedback = $state.raw<UpdateFeedback & { id: number }>();

  readonly actions: DraftActions;

  constructor(
    private readonly socket: RoomSocket,
    readonly code: string,
    /** The player on this side, for feedback like "Outbid!". Empty on a shared display. */
    readonly you: string,
    /** Gets a new guest token after the server rejects the current one. */
    private readonly renewToken: () => Promise<unknown> = async () => {},
    private readonly as: "player" | "display" = "player",
  ) {
    this.actions = socketDraftActions(socket, code);
  }

  /** Connects and starts listening. Returns a function that disconnects. */
  connect(): () => void {
    const { socket } = this;
    socket.on("connect", this.join);
    socket.on("disconnect", this.onDisconnect);
    socket.on("connect_error", this.onConnectError);
    socket.on("room:updated", this.onRoomUpdated);
    socket.on("room:deleted", this.onRoomDeleted);
    socket.on("presence", this.onPresence);
    socket.on("draft:started", this.onDraftStarted);
    socket.on("draft:update", this.onDraftUpdate);
    socket.connect();
    return () => {
      socket.off("connect", this.join);
      socket.off("disconnect", this.onDisconnect);
      socket.off("connect_error", this.onConnectError);
      socket.off("room:updated", this.onRoomUpdated);
      socket.off("room:deleted", this.onRoomDeleted);
      socket.off("presence", this.onPresence);
      socket.off("draft:started", this.onDraftStarted);
      socket.off("draft:update", this.onDraftUpdate);
      socket.disconnect();
    };
  }

  /** Starts the draft. Owner only. Everyone, this client included, then gets `draft:started`. */
  async start(): Promise<void> {
    const ack = await this.socket.emitWithAck("room:start", { code: this.code });
    if (!ack.ok) throw new RoomSocketError(ack.code);
  }

  // A reconnect is a new socket on the server, so the room has to be joined again,
  // and the snapshot it returns replaces whatever was missed.
  private join = async () => {
    const event = this.as === "display" ? "room:display" : "room:join";
    const ack = await this.socket.emitWithAck(event, { code: this.code });
    if (!ack.ok) {
      this.status = "failed";
      this.failure = ack.code;
      return;
    }
    this.room = ack.room;
    this.online = new SvelteSet(ack.connectedPlayerIds);
    if (ack.draft) this.applySnapshot(ack.draft);
    this.status = "live";
    this.failure = undefined;
    this.renewed = false;
  };

  private onDisconnect = () => {
    // A failed join stays failed: the socket reconnecting won't change the answer.
    if (this.status !== "failed") this.status = "reconnecting";
  };

  private renewed = false;

  // Socket.IO retries network failures by itself (`active` stays true). A refusal
  // from the server's auth check isn't retried: renew the token once and try again.
  private onConnectError = async (error: Error) => {
    if (this.socket.active) return;
    if (error.message === "unauthorized" && !this.renewed) {
      this.renewed = true;
      await this.renewToken();
      this.socket.connect();
      return;
    }
    this.status = "failed";
    this.failure = error.message === "unauthorized" ? "unauthorized" : "internal_error";
  };

  private onRoomUpdated = ({ room }: { room: RoomView }) => {
    // Broadcasts are the same for everyone, so they leave out `you`.
    this.room = { ...room, you: this.room?.you };
  };

  private onRoomDeleted = () => {
    this.deleted = true;
  };

  private onPresence = ({ connectedPlayerIds }: { connectedPlayerIds: string[] }) => {
    this.online = new SvelteSet(connectedPlayerIds);
  };

  private onDraftStarted = ({ room, draft }: { room: RoomView; draft: DraftSnapshot }) => {
    this.room = { ...room, you: this.room?.you };
    this.applySnapshot(draft);
  };

  private onDraftUpdate = ({ version, view, events, serverNow }: DraftUpdatePayload) => {
    const current = this.draft;
    // Without a snapshot there are no artist names yet, and the next join brings one.
    // An update older than what's shown arrived late: the view already includes it.
    if (!current || version <= current.version) return;
    this.feedback = {
      id: version,
      ...describeUpdate(current.view, events, this.you, current.artists),
    };
    this.draft = { ...current, version, view };
    this.serverOffset = serverOffset(serverNow);
  };

  private applySnapshot({ version, view, artists, serverNow }: DraftSnapshot) {
    if (this.draft && version < this.draft.version) return;
    this.draft = { version, view, artists };
    this.serverOffset = serverOffset(serverNow);
  }
}
