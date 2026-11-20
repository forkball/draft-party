import { render, screen, within } from "@testing-library/svelte";
import { expect, test } from "vitest";
import {
  ANA,
  BEN,
  CAL,
  foldedOn,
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

test("the opener is marked while the opening offer is due", () => {
  renderStrip(opening);
  expect(card("Ana").textContent).toMatch(/, opener/);
});

test("once bidding starts, nobody is marked as the opener", () => {
  renderStrip(holding);
  expect(screen.getByRole("list").textContent).not.toMatch(/, opener/);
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
