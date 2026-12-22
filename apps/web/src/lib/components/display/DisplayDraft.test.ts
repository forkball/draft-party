import type { ArtistSample } from "@draft/api";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { ANA, ARTISTS, BEN, holding, outbid, skipped, viewOf } from "#lib/fixtures/draft.ts";
import { ApiError } from "#lib/api/client.ts";
import { samplePlayer } from "#lib/samples/player.svelte.ts";
import DisplayDraft from "./DisplayDraft.svelte";

// The shared sample player, with a fake Deezer and a fake audio element.
const { audio, load } = vi.hoisted(() => ({
  audio: { src: "", onended: null, play: vi.fn(async () => {}), pause: vi.fn() },
  load: vi.fn(async (id: string): Promise<ArtistSample> => ({
    previewUrl: `https://cdnt-preview.dzcdn.net/${id}.mp3`,
    track: "Top Track",
    trackUrl: "https://www.deezer.com/track/1",
    source: "deezer",
    next: [],
  })),
}));
vi.mock("#lib/samples/player.svelte.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("#lib/samples/player.svelte.ts")>();
  const samplePlayer = new original.SamplePlayer({
    load,
    createAudio: () => audio as unknown as HTMLAudioElement,
  });
  return { ...original, samplePlayer };
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  samplePlayer.stop();
});

function renderBoard(sound = false, moment = outbid()) {
  const { state, now } = moment;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  const result = render(DisplayDraft, {
    view: viewOf(state, ""),
    artists: ARTISTS,
    serverOffset: 0,
    bids: [
      { playerId: BEN, amount: 6 },
      { playerId: ANA, amount: 3 },
    ],
    colors: { [ANA]: "blue", [BEN]: "orange" },
    sound,
  });
  return { state, rerender: result.rerender };
}

test("shows the artist, the countdown and who has bid, newest first", () => {
  const { state } = renderBoard();

  const lot = screen.getByRole("region", { name: "Up for auction" });
  expect(within(lot).getByRole("heading").textContent).toContain(
    ARTISTS[state.lot!.artistId]!.name,
  );
  expect(screen.getByRole("timer")).toBeTruthy();
  const bids = within(screen.getByRole("region", { name: "Bids" })).getAllByRole("listitem");
  expect(bids.map((bid) => bid.textContent?.replace(/\s+/g, " ").trim())).toEqual([
    "Ben $6",
    "Ana $3",
  ]);
});

test("after a skip, it says bidding is open rather than waiting for the opener", async () => {
  const { rerender } = renderBoard(false, skipped());
  await rerender({ bids: [] });
  const bids = screen.getByRole("region", { name: "Bids" });
  expect(within(bids).getByText("No bids yet. Bidding starts at $1.")).toBeTruthy();
});

test("plays nothing until the sound is on, and has no play button of its own", () => {
  renderBoard(false);
  expect(samplePlayer.current).toBeNull();
  expect(screen.queryByRole("button", { name: /sample/ })).toBeNull();
});

test("a bid on the same artist doesn't restart their sample", async () => {
  const { state, rerender } = renderBoard(true, holding());
  await waitFor(() => expect(samplePlayer.playing).toBe(true));

  const next = outbid();
  await rerender({ view: viewOf(next.state, "") });

  expect(next.state.lot!.artistId).toBe(state.lot!.artistId);
  expect(samplePlayer.current).toBe(state.lot!.artistId);
  expect(load).toHaveBeenCalledTimes(1);
  expect(audio.pause).not.toHaveBeenCalled();
});

test("a sample that didn't load can be tried again", async () => {
  load.mockRejectedValueOnce(new ApiError(502, "sample_unavailable", "no answer"));
  const { state } = renderBoard(true);

  await fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

  await waitFor(() => expect(samplePlayer.playing).toBe(true));
  expect(samplePlayer.current).toBe(state.lot!.artistId);
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
});

test("an artist with no sample offers no second try", async () => {
  load.mockRejectedValueOnce(new ApiError(404, "no_sample", "none"));
  renderBoard(true);
  expect(await screen.findByText("There's no sample of this artist.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
});
