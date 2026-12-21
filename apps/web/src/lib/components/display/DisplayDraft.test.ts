import { render, screen, within } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { ANA, ARTISTS, BEN, outbid, viewOf } from "#lib/fixtures/draft.ts";
import { samplePlayer } from "#lib/samples/player.svelte.ts";
import DisplayDraft from "./DisplayDraft.svelte";

afterEach(() => vi.useRealTimers());

function renderBoard(sound = false) {
  const { state, now } = outbid();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  render(DisplayDraft, {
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
  return state;
}

test("shows the artist, the countdown and who has bid, newest first", () => {
  const state = renderBoard();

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

test("plays nothing until the sound is on, and has no play button of its own", () => {
  renderBoard(false);
  expect(samplePlayer.current).toBeNull();
  expect(screen.queryByRole("button", { name: /sample/ })).toBeNull();
});
