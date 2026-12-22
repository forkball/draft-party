import type { ArtistSample } from "@draft/api";
import { expect, test, vi } from "vitest";
import { ApiError } from "#lib/api/client.ts";
import { AUTOPLAY_KEY, SamplePlayer } from "./player.svelte.ts";

const track = (title: string) => ({
  previewUrl: `https://cdnt-preview.dzcdn.net/${title}.mp3`,
  track: title,
  trackUrl: `https://www.deezer.com/track/${title}`,
  source: "deezer" as const,
});
const sample = (title: string, next: string[] = []): ArtistSample => ({
  ...track(title),
  next: next.map(track),
});

function fakeAudio(play: () => Promise<void> = async () => {}) {
  return { src: "", onended: null as (() => void) | null, play: vi.fn(play), pause: vi.fn() };
}

function setup(load = vi.fn(async (id: string) => sample(id)), audio = fakeAudio()) {
  const player = new SamplePlayer({
    load,
    createAudio: () => audio as unknown as HTMLAudioElement,
  });
  return { player, audio, load };
}

test("plays an artist's sample, and stops it on a second press", async () => {
  const { player, audio } = setup();
  await player.toggle("radiohead");
  expect(audio.src).toBe("https://cdnt-preview.dzcdn.net/radiohead.mp3");
  expect(player).toMatchObject({ current: "radiohead", playing: true });
  expect(player.sample?.track).toBe("radiohead");

  await player.toggle("radiohead");
  expect(audio.pause).toHaveBeenCalled();
  expect(player).toMatchObject({ current: null, playing: false, sample: null });
});

test("plays one sample at a time, and stops at its end", async () => {
  const { player, audio } = setup();
  await player.toggle("radiohead");
  await player.toggle("bjork");
  expect(audio.src).toBe("https://cdnt-preview.dzcdn.net/bjork.mp3");
  expect(player.current).toBe("bjork");

  audio.onended!();
  expect(player).toMatchObject({ current: null, playing: false });
});

test("a later press wins over a sample still loading", async () => {
  let resolveFirst!: (s: ArtistSample) => void;
  const load = vi.fn((id: string) =>
    id === "slow"
      ? new Promise<ArtistSample>((r) => (resolveFirst = r))
      : Promise.resolve(sample(id)),
  );
  const { player, audio } = setup(load);
  const first = player.toggle("slow");
  expect(player).toMatchObject({ current: "slow", playing: false });
  await player.toggle("bjork");
  resolveFirst(sample("slow"));
  await first;
  expect(player.current).toBe("bjork");
  expect(audio.src).toBe("https://cdnt-preview.dzcdn.net/bjork.mp3");
});

test("says why a sample didn't play", async () => {
  const { player } = setup(
    vi.fn(async () => {
      throw new ApiError(404, "no_sample", "There's no sample of that artist");
    }),
  );
  await player.toggle("lucy");
  expect(player.current).toBeNull();
  expect(player.error).toEqual({
    artistId: "lucy",
    message: "There's no sample of this artist.",
    blocked: false,
    final: true,
  });

  const refused = setup(
    undefined,
    fakeAudio(() => Promise.reject(new DOMException("nope"))),
  );
  await refused.player.toggle("radiohead");
  expect(refused.player.error).toEqual({
    artistId: "radiohead",
    message: "The sample didn't play.",
    blocked: false,
  });
});

test("says to press play when the browser blocks auto-play", async () => {
  const { player } = setup(
    undefined,
    fakeAudio(() => Promise.reject(new DOMException("no gesture", "NotAllowedError"))),
  );
  await player.play("radiohead");
  expect(player.error?.message).toMatch(/Press play/);
  expect(player.error?.blocked).toBe(true);
});

test("play() leaves a sample already playing alone", async () => {
  const { player, load } = setup();
  await player.play("radiohead");
  await player.play("radiohead");
  expect(load).toHaveBeenCalledTimes(1);
  expect(player.current).toBe("radiohead");
});

test("remembers auto-play on this device", () => {
  localStorage.removeItem(AUTOPLAY_KEY);
  expect(setup().player.autoplay).toBe(false);
  setup().player.setAutoplay(true);
  expect(setup().player.autoplay).toBe(true);
  localStorage.removeItem(AUTOPLAY_KEY);
});

test("plays the artist's next tracks as each one ends, then stops", async () => {
  const { player, audio } = setup(vi.fn(async (id: string) => sample(id, ["two", "three"])));
  await player.toggle("radiohead");
  expect(player.sample?.track).toBe("radiohead");

  audio.onended!();
  await vi.waitFor(() => expect(player.sample?.track).toBe("two"));
  expect(audio.src).toBe("https://cdnt-preview.dzcdn.net/two.mp3");
  expect(player).toMatchObject({ current: "radiohead", playing: true });

  audio.onended!();
  await vi.waitFor(() => expect(player.sample?.track).toBe("three"));
  audio.onended!();
  expect(player).toMatchObject({ current: null, playing: false, sample: null });
});

test("a later track that won't play ends the samples quietly", async () => {
  let calls = 0;
  const audio = fakeAudio(() =>
    ++calls === 1 ? Promise.resolve() : Promise.reject(new DOMException("gone")),
  );
  const { player } = setup(
    vi.fn(async (id: string) => sample(id, ["two"])),
    audio,
  );
  await player.toggle("radiohead");
  audio.onended!();
  await vi.waitFor(() => expect(player.current).toBeNull());
  expect(player.error).toBeNull();
});

test("plays the one track an API without `next` sends", async () => {
  const { player, audio } = setup(vi.fn(async (id: string) => track(id) as ArtistSample));
  await player.toggle("radiohead");
  expect(player.playing).toBe(true);
  audio.onended!();
  expect(player.current).toBeNull();
});

test("a press unlocks the audio element once, for samples that start on their own", async () => {
  const { player, audio } = setup();
  player.unlock();
  expect(audio.src).toMatch(/^data:audio/);
  expect(player).toMatchObject({ current: null, playing: false });
  await Promise.resolve();

  player.unlock();
  expect(audio.play).toHaveBeenCalledTimes(1);

  await player.play("radiohead");
  expect(audio.src).toMatch(/radiohead/);
});

test("a press leaves a sample alone, and one the browser refuses is tried again", async () => {
  const refuse = async () => {
    throw new DOMException("no", "NotAllowedError");
  };
  const { player, audio } = setup(undefined, fakeAudio(refuse));
  player.unlock();
  await Promise.resolve();
  player.unlock();
  expect(audio.play).toHaveBeenCalledTimes(2);

  audio.play.mockImplementation(async () => {});
  await player.play("radiohead");
  player.unlock();
  expect(audio.src).toMatch(/radiohead/);
});
