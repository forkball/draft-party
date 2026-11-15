import type { RoomSummary } from "@draft/api";
import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { apiError } from "./fixtures.ts";
import RoomsSection from "./RoomsSection.svelte";

const room: RoomSummary = { code: "K7MPQ2", status: "lobby", players: 2, maxPlayers: 4 };

test("lists the rooms it loads, each linking to its page", async () => {
  render(RoomsSection, { title: "Open lobbies", empty: "None", load: async () => [room] });

  expect(screen.getByRole("heading", { name: "Open lobbies" })).toBeTruthy();
  const link = await screen.findByRole("link", { name: /K7MPQ2/ });
  expect(link.getAttribute("href")).toBe("/r/K7MPQ2");
});

test.each([
  { title: "Your rooms", empty: "You haven't joined any rooms yet." },
  { title: "Open lobbies", empty: "No public rooms are waiting for players right now." },
])("$title shows its empty state", async ({ title, empty }) => {
  render(RoomsSection, { title, empty, load: async () => [] });

  expect(await screen.findByText(empty)).toBeTruthy();
  expect(screen.queryByRole("list")).toBeNull();
});

test("shows a readable message when loading fails", async () => {
  render(RoomsSection, {
    title: "Open lobbies",
    empty: "None",
    load: () => Promise.reject(apiError(429, "rate_limited")),
  });

  expect((await screen.findByRole("alert")).textContent).toMatch(/Too many tries/);
});
