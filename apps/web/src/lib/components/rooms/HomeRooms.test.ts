import type { FinishedRoomSummary, RoomSummary } from "@draft/api";
import { render, screen } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { apiError } from "../../fixtures/api.ts";
import HomeRooms from "./HomeRooms.svelte";

const room: RoomSummary = { code: "K7MPQ2", status: "lobby", players: 2, maxPlayers: 4 };
const finished: FinishedRoomSummary = {
  code: "BX4TRN",
  players: 2,
  votingEndedAt: "2026-11-20T12:00:00Z",
  winners: ["Ben"],
  youWon: false,
};
const loadResults = async () => [];

/** A promise the test resolves when it chooses. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

test("loads both lists at once, behind one spinner and no titles", async () => {
  const mine = deferred<RoomSummary[]>();
  const lobbies = deferred<RoomSummary[]>();
  const loadMine = vi.fn(() => mine.promise);
  const loadLobbies = vi.fn(() => lobbies.promise);
  render(HomeRooms, { loadMine, loadResults, loadLobbies });

  expect(loadMine).toHaveBeenCalledOnce();
  expect(loadLobbies).toHaveBeenCalledOnce();
  expect(screen.getAllByRole("status")).toHaveLength(1);
  expect(screen.getByRole("status").textContent).toMatch(/Loading rooms/);
  expect(screen.queryByRole("heading")).toBeNull();

  // One list arriving isn't enough: they appear together.
  mine.resolve([room]);
  await Promise.resolve();
  expect(screen.queryByRole("heading")).toBeNull();

  lobbies.resolve([]);
  expect(await screen.findByRole("heading", { name: "Your rooms" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Open lobbies" })).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();
});

test("links each room to its page", async () => {
  render(HomeRooms, { loadMine: async () => [], loadResults, loadLobbies: async () => [room] });

  const link = await screen.findByRole("link", { name: /K7MPQ2/ });
  expect(link.getAttribute("href")).toBe("/r/K7MPQ2");
});

test("shows an empty state for each list", async () => {
  render(HomeRooms, { loadMine: async () => [], loadResults, loadLobbies: async () => [] });

  expect(await screen.findByText("You're not in any rooms right now.")).toBeTruthy();
  expect(screen.getByText("No public rooms are waiting for players right now.")).toBeTruthy();
  expect(screen.queryByRole("list")).toBeNull();
});

test("a list that fails shows a readable message, and the other still shows", async () => {
  render(HomeRooms, {
    loadMine: async () => [room],
    loadResults,
    loadLobbies: () => Promise.reject(apiError(429, "rate_limited")),
  });

  expect((await screen.findByRole("alert")).textContent).toMatch(/Too many tries/);
  expect(screen.getByRole("link", { name: /K7MPQ2/ })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Open lobbies" })).toBeTruthy();
});

test("shows recent results only when there are some, linked to the voting page", async () => {
  const { unmount } = render(HomeRooms, {
    loadMine: async () => [],
    loadResults,
    loadLobbies: async () => [],
  });
  expect(await screen.findByRole("heading", { name: "Your rooms" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Recent results" })).toBeNull();
  unmount();

  render(HomeRooms, {
    loadMine: async () => [],
    loadResults: async () => [finished],
    loadLobbies: async () => [],
  });
  expect(await screen.findByRole("heading", { name: "Recent results" })).toBeTruthy();
  const link = screen.getByRole("link", { name: /BX4TRN/ });
  expect(link.getAttribute("href")).toBe("/vote/BX4TRN");
  expect(link.textContent).toMatch(/Ben won/);
});

test("recent results that fail to load show a readable message", async () => {
  render(HomeRooms, {
    loadMine: async () => [],
    loadResults: () => Promise.reject(apiError(429, "rate_limited")),
    loadLobbies: async () => [],
  });

  expect(await screen.findByRole("heading", { name: "Recent results" })).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toMatch(/Too many tries/);
});
