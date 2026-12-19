import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { expect, test } from "vitest";
import {
  ANA,
  ARTISTS,
  complete,
  fullLineup,
  opening,
  viewOf,
  type Moment,
} from "#lib/fixtures/draft.ts";
import { finishAnimationsAtOnce } from "#lib/fixtures/animations.ts";
import RoundTrack from "./RoundTrack.svelte";

finishAnimationsAtOnce();

function renderTrack(build: () => Moment) {
  const { state } = build();
  render(RoundTrack, { view: viewOf(state, ANA), artists: ARTISTS });
  return state;
}

const roundButton = () => screen.getByRole("button", { expanded: false, name: /round, lot/ });

test("the first lot: the openers' round, with the rest of the tiers to come", () => {
  renderTrack(opening);
  // Three players get six lots a round.
  expect(roundButton().getAttribute("aria-label")).toBe("Opener round, lot 1 of 6");
  expect(screen.queryByText(/round done/)).toBeNull();
  expect(screen.queryByTestId("round-lots")).toBeNull();
});

test("tapping the round shows its lots: who won each for how much, the one up now, and the rest", () => {
  const state = renderTrack(fullLineup);
  void fireEvent.click(roundButton());
  flushSync();
  const lots = screen.getByTestId("round-lots");
  const won = within(lots).getAllByRole("button");
  expect(won).toHaveLength(5);
  for (const tile of won) expect(tile.textContent).toContain("$2");
  expect(within(lots).getByText(/up now/).parentElement!.textContent).toContain("$2");

  // Tapping a lot shows its artist.
  const first = ARTISTS[state.round.results[0]!.artistId]!.name;
  expect(within(won[0]!).queryByText(first)).toBeNull();
  void fireEvent.click(won[0]!);
  flushSync();
  expect(won[0]!.getAttribute("aria-expanded")).toBe("true");
  expect(within(won[0]!).getByText(first)).toBeTruthy();
});

test("the last round has every other tier done", () => {
  renderTrack(complete);
  expect(screen.getAllByText(/round done/)).toHaveLength(4);
  expect(roundButton().getAttribute("aria-label")).toMatch(/^Headliner round/);
});
