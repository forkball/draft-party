import type { ResultsResponse } from "@draft/api";
import { render, screen, within } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { apiError } from "../../fixtures/api.ts";
import ResultsView from "./ResultsView.svelte";

const results: ResultsResponse = {
  code: "K7MPQ2",
  status: "voting",
  votingAudience: "players",
  genres: [],
  decades: [],
  budget: 30,
  anonymous: false,
  players: [
    {
      playerId: "a",
      displayName: "Ana",
      color: null,
      spent: 20,
      remaining: 10,
      lineup: [
        { artistId: "radiohead", name: "Radiohead", tier: 1, price: 12 },
        { artistId: "bjork", name: "Björk", tier: 2, price: 8 },
      ],
    },
    {
      playerId: "b",
      displayName: "Ben",
      color: null,
      spent: 9,
      remaining: 21,
      lineup: [{ artistId: "blur", name: "Blur", tier: 1, price: 9 }],
    },
  ],
};

const never = () => new Promise<ResultsResponse>(() => {});

test("shows each lineup as billed, with tiers, prices, and what was spent and left", () => {
  render(ResultsView, { code: "K7MPQ2", access: "public", results, load: never });

  expect(screen.getByRole("heading", { level: 1, name: "Lineups for room K7MPQ2" })).toBeTruthy();
  const ana = within(screen.getByRole("list", { name: "Ana's lineup" }));
  expect(
    ana.getAllByRole("listitem").map((item) => item.textContent?.replace(/\s+/g, " ").trim()),
  ).toEqual([
    "Radiohead on Spotify (opens in a new tab) Headliner $12",
    "Björk on Spotify (opens in a new tab) Sub-headliner $8",
  ]);
  expect(screen.getByText("Spent $20 · $10 left")).toBeTruthy();
  expect(screen.getByText("Spent $9 · $21 left")).toBeTruthy();
});

test("each artist links to a Spotify search for their name, in a new tab", () => {
  render(ResultsView, { code: "K7MPQ2", access: "public", results, load: never });

  const link = screen.getByRole("link", { name: "Björk on Spotify (opens in a new tab)" });
  expect(link.getAttribute("href")).toBe("https://open.spotify.com/search/Bj%C3%B6rk");
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toBe("noopener noreferrer");
});

test("the draft settings say which genres the room drafted from, and the budget", async () => {
  const { rerender } = render(ResultsView, {
    code: "K7MPQ2",
    access: "public",
    results,
    load: never,
  });
  const genres = () =>
    within(screen.getByRole("list", { name: "Genres" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent?.trim());
  expect(genres()).toEqual(["Any genre"]);
  expect(
    within(screen.getByRole("region", { name: "Draft settings" })).getByText("$30 per player"),
  ).toBeTruthy();

  await rerender({ results: { ...results, genres: ["rock", "jazz"] } });
  expect(genres()).toEqual(["Rock", "Jazz"]);
});

test("links to the vote while voting is open, and not after", async () => {
  const { rerender } = render(ResultsView, {
    code: "K7MPQ2",
    access: "public",
    results,
    load: never,
  });
  const link = screen.getByRole("link", { name: "Vote on the lineups" });
  expect(link.getAttribute("href")).toBe("/vote/K7MPQ2");

  await rerender({ results: { ...results, status: "closed" } });
  expect(screen.queryByRole("link", { name: "Vote on the lineups" })).toBeNull();
});

test("in a players-only room, loads the lineups in the browser", async () => {
  const load = vi.fn(async () => results);
  render(ResultsView, { code: "K7MPQ2", access: "players_only", results: null, load });

  expect(screen.getByRole("status").textContent).toMatch(/Loading the lineups/);
  expect(await screen.findByRole("list", { name: "Ben's lineup" })).toBeTruthy();
  expect(load).toHaveBeenCalledOnce();
});

test("in a players-only room, tells someone who isn't a player", async () => {
  const load = vi.fn(async () => {
    throw apiError(403, "not_a_player");
  });
  render(ResultsView, { code: "K7MPQ2", access: "players_only", results: null, load });

  expect((await screen.findByRole("alert")).textContent).toMatch(
    /Only the players in this room can see that/,
  );
});

test("before the draft has finished, says so and links back to the room", () => {
  const load = vi.fn(never);
  render(ResultsView, { code: "K7MPQ2", access: "not_finished", results: null, load });

  expect(screen.getByText("The lineups are ready once the draft ends.")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Back to the room" }).getAttribute("href")).toBe(
    "/r/K7MPQ2",
  );
  expect(load).not.toHaveBeenCalled();
});
