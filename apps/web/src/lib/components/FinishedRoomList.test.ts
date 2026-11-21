import type { FinishedRoomSummary } from "@draft/api";
import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import FinishedRoomList from "./FinishedRoomList.svelte";

const room = (overrides: Partial<FinishedRoomSummary>): FinishedRoomSummary => ({
  code: "K7MPQ2",
  players: 2,
  votingEndedAt: "2026-11-20T12:00:00Z",
  winners: ["Ben"],
  youWon: false,
  ...overrides,
});

test("links each room to its results on the voting page", () => {
  render(FinishedRoomList, { rooms: [room({})] });

  expect(screen.getByRole("link", { name: /K7MPQ2/ }).getAttribute("href")).toBe("/vote/K7MPQ2");
  expect(screen.getByRole("listitem").textContent).toMatch(/Ben won\s*· Ended/);
});

test.each([
  { winners: ["Ben"], youWon: false, text: "Ben won" },
  { winners: ["Ana"], youWon: true, text: "You won" },
  { winners: ["Ana", "Ben"], youWon: false, text: "Ana and Ben shared the win" },
  { winners: ["Ana", "Ben"], youWon: true, text: "You shared the win" },
])("says $text", ({ winners, youWon, text }) => {
  render(FinishedRoomList, { rooms: [room({ winners, youWon })] });

  expect(screen.getByText(text)).toBeTruthy();
});
