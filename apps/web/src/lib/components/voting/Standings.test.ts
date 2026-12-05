import type { Pick } from "@draft/api";
import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import PlaceBreakdown from "./PlaceBreakdown.svelte";
import Standings from "./Standings.svelte";

const pick: Pick = {
  ballots: 3,
  standings: [
    { playerId: "ana", spent: 20, score: 6, places: [2, 1] },
    { playerId: "ben", spent: 25, score: 3, places: [1, 2] },
  ],
  winners: ["ana"],
  tiebreak: "none",
};
const nameOf = (id: string) => ({ ana: "Ana", ben: "Ben" })[id] ?? "";

test.each([
  ["standings", Standings],
  ["place breakdown", PlaceBreakdown],
] as const)("the %s fill the winner's trophy with their color", (_, component) => {
  render(component, { pick, format: "ranked", nameOf, colorOf: () => "teal" });
  const trophies = screen.getAllByLabelText("Winner");
  expect(trophies).toHaveLength(1);
  expect(trophies[0]?.getAttribute("data-color")).toBe("teal");
});

test("without a color, as while names are hidden, the trophy keeps the accent", () => {
  render(Standings, { pick, format: "ranked", nameOf, colorOf: () => null });
  const trophy = screen.getByLabelText("Winner");
  expect(trophy.hasAttribute("data-color")).toBe(false);
  expect(trophy.getAttribute("class")).toMatch(/text-primary/);
});
