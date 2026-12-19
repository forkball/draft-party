import type { Pick } from "@draft/api";
import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import PlaceBreakdown from "./PlaceBreakdown.svelte";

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

test("the winner's trophy is filled with their color", () => {
  render(PlaceBreakdown, { pick, format: "ranked", nameOf, colorOf: () => "teal" });
  const trophies = screen.getAllByLabelText("Winner");
  expect(trophies).toHaveLength(1);
  expect(trophies[0]?.getAttribute("data-color")).toBe("teal");
  // The fill reaches the base too, not only the cup.
  expect(trophies[0]?.querySelector("[data-trophy-base]")).not.toBeNull();
});

test("without a color, as while names are hidden, the trophy keeps the accent", () => {
  render(PlaceBreakdown, { pick, format: "ranked", nameOf, colorOf: () => null });
  const trophy = screen.getByLabelText("Winner");
  expect(trophy.hasAttribute("data-color")).toBe(false);
  expect(trophy.getAttribute("class")).toMatch(/text-primary/);
});

test("the circles marking your vote are in your color", () => {
  render(PlaceBreakdown, {
    pick,
    format: "ranked",
    nameOf,
    yours: ["ben", "ana"],
    yourColor: "green",
  });
  const mine = screen.getAllByText(/including your vote/).map((text) => text.parentElement!);
  expect(mine).toHaveLength(2);
  for (const circle of mine) {
    expect(circle.getAttribute("data-color")).toBe("green");
    expect(circle.getAttribute("style")).toMatch(/--player-green/);
  }
});

test("without your color, as for the crowd, the circles keep the accent", () => {
  render(PlaceBreakdown, { pick, format: "ranked", nameOf, yours: ["ben", "ana"] });
  const circle = screen.getAllByText(/including your vote/)[0]!.parentElement!;
  expect(circle.hasAttribute("data-color")).toBe(false);
  expect(circle.getAttribute("class")).toMatch(/bg-primary/);
});

test("a top-picks vote has a column for each pick, however many lineups there are", () => {
  const five = ["ana", "ben", "cal", "dee", "eve"];
  render(PlaceBreakdown, {
    pick: {
      ballots: 2,
      standings: five.map((playerId, index) => ({
        playerId,
        spent: 20,
        score: 5 - index,
        places: [0, 0, 0],
      })),
      winners: ["ana"],
      tiebreak: "none",
    },
    format: "top_picks",
    nameOf: (id) => id,
  });
  const headers = screen.getAllByRole("columnheader").map((cell) => cell.textContent?.trim());
  expect(headers).toEqual(["Lineup", "1st", "2nd", "3rd", "Points"]);
  expect(screen.getAllByRole("row")).toHaveLength(6);
});
