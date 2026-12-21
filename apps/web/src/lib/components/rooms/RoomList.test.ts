import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import type { RoomSummary } from "@draft/api";
import RoomList from "./RoomList.svelte";

const rooms: RoomSummary[] = [
  { code: "K7MPQ2", status: "lobby", players: 2, maxPlayers: 4, isOwner: true },
  { code: "BX4TRN", status: "voting", players: 4, maxPlayers: 4 },
];

test("links each room to its page, with status and player count", () => {
  render(RoomList, { rooms, empty: "None" });

  const items = screen.getAllByRole("listitem");
  expect(items).toHaveLength(2);
  expect(screen.getByRole("link", { name: /K7MPQ2/ }).getAttribute("href")).toBe("/r/K7MPQ2");
  expect(items[0]?.textContent).toMatch(/In the lobby · 2\/4 players\s*· You're the owner/);
  expect(items[1]?.textContent).toMatch(/Voting · 4\/4 players/);
  expect(items[1]?.textContent).not.toMatch(/owner/);
});

test("links a room you host to its display", () => {
  render(RoomList, {
    rooms: [
      { code: "K7MPQ2", status: "lobby", players: 2, maxPlayers: 4, isOwner: true, hosting: true },
    ],
    empty: "None",
  });

  expect(screen.getByRole("link", { name: /K7MPQ2/ }).getAttribute("href")).toBe(
    "/r/K7MPQ2/display",
  );
  expect(screen.getByRole("listitem").textContent).toMatch(/You're hosting/);
});

test("shows the empty message when there are no rooms", () => {
  render(RoomList, { rooms: [], empty: "No rooms yet." });

  expect(screen.queryByRole("list")).toBeNull();
  expect(screen.getByText("No rooms yet.")).toBeTruthy();
});
