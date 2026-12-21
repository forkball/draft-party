import type { ArtistSample, PlayerResults } from "@draft/api";
import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { ApiError } from "#lib/api/client.ts";
import Lineups from "./Lineups.svelte";

// The shared player, with a fake API and a fake audio element: Oasis's samples are from iTunes.
const audio = { src: "", onended: null, play: vi.fn(async () => {}), pause: vi.fn() };
vi.mock("#lib/samples/player.svelte.ts", async (importOriginal) => {
  const { SamplePlayer } = await importOriginal<typeof import("#lib/samples/player.svelte.ts")>();
  const samplePlayer = new SamplePlayer({
    load: async (id): Promise<ArtistSample> => {
      if (id === "blur") throw new ApiError(404, "no_sample", "There's no sample of that artist");
      if (id === "oasis") {
        return {
          previewUrl: "https://audio-ssl.itunes.apple.com/oasis.m4a",
          track: "Wonderwall",
          trackUrl: "https://music.apple.com/us/song/wonderwall/1",
          source: "itunes",
          next: [],
        };
      }
      return {
        previewUrl: `https://cdnt-preview.dzcdn.net/${id}.mp3`,
        track: "Creep",
        trackUrl: "https://www.deezer.com/track/138547415",
        source: "deezer",
        next: [],
      };
    },
    createAudio: () => audio as unknown as HTMLAudioElement,
  });
  return { SamplePlayer, samplePlayer };
});

const players: PlayerResults[] = [
  {
    playerId: "a",
    displayName: "Ana",
    color: null,
    lineupName: null,
    spent: 12,
    remaining: 18,
    lineup: [
      { artistId: "radiohead", name: "Radiohead", tier: 1, price: 12 },
      { artistId: "blur", name: "Blur", tier: 2, price: 0 },
      { artistId: "oasis", name: "Oasis", tier: 2, price: 0 },
    ],
  },
];

test("shows the player's color by their name, and none while names are hidden", () => {
  render(Lineups, {
    players: [
      { ...players[0]!, color: "green" },
      { ...players[0]!, playerId: "b", displayName: "Lineup B", color: null },
    ],
  });
  const [named, hidden] = screen.getAllByRole("heading", { level: 2 });
  expect(named?.querySelector("[data-color]")?.getAttribute("data-color")).toBe("green");
  expect(hidden?.querySelector("[data-color]")).toBeNull();
});

test("plays a sample of an artist, crediting the track on Deezer", async () => {
  render(Lineups, { players });
  await userEvent.click(screen.getByRole("button", { name: "Play a sample of Radiohead" }));

  expect(audio.src).toBe("https://cdnt-preview.dzcdn.net/radiohead.mp3");
  const status = await screen.findByRole("status");
  expect(status.textContent).toMatch(/Playing “Creep”.* · from Deezer$/);
  expect(within(status).getByRole("link").getAttribute("href")).toBe(
    "https://www.deezer.com/track/138547415",
  );

  await userEvent.click(screen.getByRole("button", { name: "Stop the sample of Radiohead" }));
  expect(screen.queryByRole("status")).toBeNull();
});

test("credits a sample from iTunes to Apple Music", async () => {
  render(Lineups, { players });
  await userEvent.click(screen.getByRole("button", { name: "Play a sample of Oasis" }));
  const status = await screen.findByRole("status");
  expect(status.textContent).toMatch(/Playing “Wonderwall”.* · from Apple Music$/);
  expect(
    within(status)
      .getByRole("link", { name: /on Apple Music/ })
      .getAttribute("href"),
  ).toBe("https://music.apple.com/us/song/wonderwall/1");
});

test("says when an artist has no sample", async () => {
  render(Lineups, { players });
  await userEvent.click(screen.getByRole("button", { name: "Play a sample of Blur" }));
  expect((await screen.findByRole("status")).textContent).toMatch(
    "There's no sample of this artist.",
  );
});
