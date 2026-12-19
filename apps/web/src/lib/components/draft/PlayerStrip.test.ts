import { render, screen, within } from "@testing-library/svelte";
import { MAX_PLAYERS } from "@draft/game";
import { expect, test } from "vitest";
import {
  ANA,
  BEN,
  CAL,
  fullRoomBidding,
  fullLineup,
  holding,
  opening,
  passedOn,
  skipped,
  skippedThenOpened,
  viewOf,
  type Moment,
} from "#lib/fixtures/draft.ts";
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
  expect(card("Cal").textContent).not.toMatch(/Passed/);
});

test("a player who skipped opening says so", () => {
  renderStrip(skipped, BEN);
  expect(card("Ana").textContent).toMatch(/Skipped/);
});

test("a player who skipped stays out once the lot opens", () => {
  renderStrip(skippedThenOpened, CAL);
  expect(card("Ana").textContent).toMatch(/Skipped/);
});

test("a full lineup says so", () => {
  renderStrip(fullLineup);
  expect(card("Ana").textContent).toMatch(/Full/);
});

test("the high bidder isn't marked out of the lot", () => {
  renderStrip(holding);
  expect(card("Ana").textContent).not.toMatch(/Passed|Can't afford|Full/);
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

test("fills each player's lineup bar in their color", () => {
  const { state } = opening();
  render(PlayerStrip, {
    view: viewOf(state, ANA),
    you: ANA,
    colors: { [ANA]: "teal", [BEN]: "red" },
  });
  const colorOf = (name: string) =>
    card(name).querySelector("[data-color]")?.getAttribute("data-color");
  expect(colorOf("Ana")).toBe("teal");
  expect(colorOf("Ben")).toBe("red");
  // A player without a color keeps the accent.
  expect(colorOf("Cal")).toBeUndefined();
});

test("without colors, the bars use the accent", () => {
  renderStrip(opening);
  expect(document.querySelector("[data-color]")).toBeNull();
});

test("the high bidder's ring and crown are in their color", () => {
  const { state } = holding();
  const view = viewOf(state, ANA);
  const bidder = view.lot!.highBid!.playerId;
  render(PlayerStrip, { view, you: ANA, colors: { [ANA]: "teal", [BEN]: "red", [CAL]: "pink" } });
  const rings = [...document.querySelectorAll("[data-ring-color]")];
  expect(rings).toHaveLength(1);
  expect(rings[0]?.getAttribute("data-ring-color")).toBe(
    { [ANA]: "teal", [BEN]: "red", [CAL]: "pink" }[bidder],
  );
  expect(rings[0]?.querySelector("[data-crown-color]")?.getAttribute("data-crown-color")).toBe(
    { [ANA]: "teal", [BEN]: "red", [CAL]: "pink" }[bidder],
  );
});
