import { render, screen, within } from "@testing-library/svelte";
import { MAX_PLAYERS } from "@draft/game";
import { expect, test } from "vitest";
import {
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

test("offline players get a dot, with no room for the word", () => {
  renderStrip(holding, ANA, new Set([ANA, BEN]));
  expect(card("Cal").textContent).toMatch(/Offline,/);
  expect(card("Ben").textContent).toMatch(/Online,/);
  expect(screen.queryByText("Away")).toBeNull();
});

test("the lineup count is there for screen readers", () => {
  renderStrip(fullLineup);
  expect(card("Ana").textContent).toMatch(/5\/5 artists/);
});

test("why a player is out takes the budget's place, which stays for screen readers", () => {
  renderStrip(passedOn, CAL);
  expect(within(card("Ben")).getByText("Passed")).toBeTruthy();
  expect(card("Ben").textContent).toMatch(/\$30/);
});

test(`a full room of ${MAX_PLAYERS} shows everyone's budget`, () => {
  renderStrip(fullRoomBidding, BEN);
  expect(screen.getAllByRole("listitem")).toHaveLength(MAX_PLAYERS);
  expect(card("Cal").textContent).toMatch(/\$30/);
});
