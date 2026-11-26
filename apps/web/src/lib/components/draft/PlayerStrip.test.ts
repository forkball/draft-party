import { render, screen, within } from "@testing-library/svelte";
import { MAX_PLAYERS } from "@draft/game";
import { describe, expect, test } from "vitest";
import {
  act,
  ANA,
  BEN,
  CAL,
  foldedOn,
  fullRoomBidding,
  fullLineup,
  holding,
  opening,
  passedOn,
  skipped,
  viewOf,
  type Moment,
} from "#lib/draft/fixtures.ts";
import PlayerStrip from "./PlayerStrip.svelte";

function renderStrip(build: () => Moment, you = ANA, online?: ReadonlySet<string>) {
  const { state } = build();
  render(PlayerStrip, { view: viewOf(state, you), you, online });
}

// In draft order: Ana, Ben, Cal.
const card = (name: string) =>
  within(screen.getByRole("list", { name: "Players, in draft order" }))
    .getAllByRole("listitem")
    .find((item) => item.textContent?.includes(name))!;

test("the Opener pill shows while the opening offer is due", () => {
  renderStrip(opening);
  expect(within(card("Ana")).queryByText("Opener")).not.toBeNull();
});

test("once bidding starts, nobody is marked as the opener", () => {
  renderStrip(holding);
  expect(screen.queryByText("Opener")).toBeNull();
});

test("a player who passed says so", () => {
  renderStrip(passedOn, CAL);
  expect(card("Ben").textContent).toMatch(/Passed/);
  expect(card("Cal").textContent).not.toMatch(/Passed|Folded/);
});

test("a folded player says so", () => {
  renderStrip(foldedOn, CAL);
  expect(card("Ben").textContent).toMatch(/Folded/);
});

test("a player who skipped opening says so", () => {
  renderStrip(skipped, BEN);
  expect(card("Ana").textContent).toMatch(/Skipped/);
});

test("a full lineup says so", () => {
  renderStrip(fullLineup);
  expect(card("Ana").textContent).toMatch(/Full/);
});

test("the high bidder isn't marked out of the lot", () => {
  renderStrip(holding);
  expect(card("Ana").textContent).not.toMatch(/Passed|Folded|Can't afford|Full/);
});

test("only offline players get a visible mark", () => {
  renderStrip(holding, ANA, new Set([ANA, BEN]));
  expect(within(card("Cal")).getByText("Away")).toBeTruthy();
  expect(within(card("Ben")).queryByText("Away")).toBeNull();
  expect(card("Ben").textContent).toMatch(/Online,/);
});

test("the lineup count is there for screen readers", () => {
  renderStrip(fullLineup);
  expect(card("Ana").textContent).toMatch(/5\/5 artists/);
});

describe("past 4 players, each card is one line", () => {
  test("with the budget, and the lineup for screen readers", () => {
    renderStrip(fullRoomBidding, BEN);
    expect(screen.getAllByRole("listitem")).toHaveLength(MAX_PLAYERS);
    expect(card("Cal").textContent).toMatch(/\$30/);
    expect(card("Cal").textContent).toMatch(/0\/5 artists/);
  });

  test("where why they're out takes the budget's place", () => {
    renderStrip(() => act(fullRoomBidding(), { type: "pass", playerId: CAL }), BEN);
    expect(within(card("Cal")).getByText("Passed")).toBeTruthy();
    // Still there for screen readers.
    expect(card("Cal").textContent).toMatch(/\$30/);
  });

  test("an absent player keeps the dot, without the word", () => {
    renderStrip(fullRoomBidding, BEN, new Set([ANA, BEN]));
    expect(within(card("Cal")).queryByText("Away")).toBeNull();
    expect(card("Cal").textContent).toMatch(/Offline,/);
  });
});
