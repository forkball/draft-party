import { render, screen, within } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { SCENARIOS, viewOf } from "#lib/draft/fixtures.ts";
import PlayerStrip from "./PlayerStrip.svelte";

const { build, viewer } = SCENARIOS["Opener during opening"];

test("marks each player with their color", () => {
  const view = viewOf(build().state, viewer);
  const [first, second] = view.order;
  render(PlayerStrip, { view, you: viewer, colors: { [first!]: "teal", [second!]: "red" } });

  const cards = within(screen.getByRole("list", { name: "Players, in draft order" })).getAllByRole(
    "listitem",
  );
  const colorOf = (card: HTMLElement | undefined) =>
    card?.querySelector("[data-color]")?.getAttribute("data-color");
  expect(colorOf(cards[0])).toBe("teal");
  expect(colorOf(cards[1])).toBe("red");
});

test("without colors, there are no swatches", () => {
  render(PlayerStrip, { view: viewOf(build().state, viewer), you: viewer });
  expect(document.querySelector("[data-color]")).toBeNull();
});
