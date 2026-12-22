import type { ArtistSample, SampleTrack } from "@draft/api";
import { untrack } from "svelte";
import { ApiError } from "#lib/api/client.ts";
import { errorMessage } from "#lib/errors.ts";

/** Where the browser remembers whether the draft plays each artist's sample by itself. */
export const AUTOPLAY_KEY = "draft-party:samples-autoplay";

/** An instant of silence, as a WAV. */
const SILENCE =
  "data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==";

/**
 * Plays artists' samples, one at a time: starting one stops the last. One per page, shared by
 * every play button, so two lineups never play over each other.
 */
export class SamplePlayer {
  /** The artist whose sample is loading or playing. */
  current = $state<string | null>(null);
  /** Whether it's playing yet, rather than loading. */
  playing = $state(false);
  /** The track playing, for credit. */
  sample = $state<SampleTrack | null>(null);
  /**
   * Why the last artist's sample didn't play, and whether it's because the browser refuses sound
   * until someone presses something on the page. `final` when trying again can't help: the artist
   * has no sample.
   */
  error = $state<{
    artistId: string;
    message: string;
    blocked: boolean;
    final?: boolean;
  } | null>(null);
  /**
   * Whether the draft plays each artist's sample as they come up. Off until this device turns
   * it on, so a room full of phones doesn't play at once.
   */
  autoplay = $state(false);

  #audio: HTMLAudioElement | undefined;
  #unlocked = false;
  readonly #load: (artistId: string) => Promise<ArtistSample>;
  readonly #createAudio: () => HTMLAudioElement;

  constructor({
    // Imported on the first press, so the components that hold a play button don't need the
    // API's settings to render, as in their tests.
    load = async (id: string) => (await import("#lib/api/endpoints.ts")).artists().sample(id),
    createAudio = () => new Audio(),
  }: {
    load?: (artistId: string) => Promise<ArtistSample>;
    createAudio?: () => HTMLAudioElement;
  } = {}) {
    this.#load = load;
    this.#createAudio = createAudio;
    // Storage can throw (private browsing, blocked storage, the server): then it's off.
    try {
      this.autoplay = localStorage.getItem(AUTOPLAY_KEY) === "on";
    } catch {
      this.autoplay = false;
    }
  }

  setAutoplay(on: boolean): void {
    this.autoplay = on;
    try {
      localStorage.setItem(AUTOPLAY_KEY, on ? "on" : "off");
    } catch {
      // Not remembered, that's all.
    }
  }

  /**
   * Call it while handling a press, so samples can start on their own later. Safari only lets an
   * audio element do that once it has played during a press, and a sample loads too late to count.
   */
  unlock(): void {
    // A track in the element is playing already, or about to.
    if (this.#unlocked || this.sample) return;
    const audio = (this.#audio ??= this.#createAudio());
    audio.src = SILENCE;
    audio.play().then(
      () => (this.#unlocked = true),
      // Refused, or a sample took its place: the next press tries again.
      () => {},
    );
  }

  /** Plays the artist's sample, unless it's already playing. */
  async play(artistId: string): Promise<void> {
    if (this.current !== artistId) await this.toggle(artistId);
  }

  /** Plays the artist's sample, or stops it if it's the one playing. */
  async toggle(artistId: string): Promise<void> {
    if (this.current === artistId) return this.stop();
    this.stop();
    this.current = artistId;
    this.error = null;
    try {
      // Asked for now rather than with the page: Deezer's links expire within minutes.
      const sample = await this.#load(artistId);
      if (this.current !== artistId) return; // Another press came first.
      // An API from before `next` sends just the one track.
      await this.#play(artistId, [sample, ...(sample.next ?? [])]);
    } catch (e) {
      if (this.current !== artistId) return;
      this.stop();
      // Browsers refuse sound the page starts on its own until the player has tapped it,
      // which can happen to auto-play after a reload.
      const blocked = e instanceof DOMException && e.name === "NotAllowedError";
      const message =
        e instanceof ApiError
          ? errorMessage(e)
          : blocked
            ? "Your browser didn't let the sample start on its own. Press play to hear it."
            : "The sample didn't play.";
      const final = e instanceof ApiError && e.code === "no_sample";
      this.error = { artistId, message, blocked, ...(final && { final }) };
    }
  }

  /** Plays the first track, then each of the rest as the one before ends. */
  async #play(artistId: string, [track, ...rest]: SampleTrack[]): Promise<void> {
    if (!track) return this.stop();
    const audio = (this.#audio ??= this.#createAudio());
    audio.onended = () => {
      if (this.current !== artistId) return;
      // A later track that won't play just ends the samples: the first one did play.
      this.#play(artistId, rest).catch(() => {
        if (this.current === artistId) this.stop();
      });
    };
    audio.src = track.previewUrl;
    this.sample = track;
    await audio.play();
    if (this.current === artistId) this.playing = true;
  }

  stop(): void {
    this.#audio?.pause();
    this.current = null;
    this.playing = false;
    this.sample = null;
  }
}

export const samplePlayer = new SamplePlayer();

/**
 * For a component showing a draft: starts each lot's artist as they come up, while `autoplay`
 * says to, and stops a sample when its lot ends, so it never plays over the next artist. Stops
 * whatever is playing when the component goes. Call it while the component initializes.
 */
export function playEachLot(
  player: SamplePlayer,
  lotArtist: () => string | undefined,
  autoplay: () => boolean,
): void {
  // Derived, so the effect reruns only when the artist or the setting changes: each bid sends
  // a new view of the same lot, and rerunning on it would restart the sample.
  const current = $derived(lotArtist());
  const on = $derived(autoplay());
  $effect(() => {
    const artistId = current;
    // Untracked, so stopping it by hand doesn't start it again.
    if (artistId && on) untrack(() => void player.play(artistId));
    return () => {
      if (player.current === artistId) player.stop();
    };
  });
  $effect(() => () => player.stop());
}
