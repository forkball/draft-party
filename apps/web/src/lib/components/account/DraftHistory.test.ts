import type { HistoryResponse, HistoryRoom } from "@draft/api";
import { render, screen, within } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { apiError } from "../fixtures.ts";
import DraftHistory from "./DraftHistory.svelte";

const room = (overrides: Partial<HistoryRoom>): HistoryRoom => ({
  code: "K7MPQ2",
  visibility: "private",
  genres: [],
  draftedAt: "2026-11-18T12:00:00Z",
  status: "closed",
  players: ["Ana", "Ben", "Cal"],
  displayName: "Ana",
  playersPick: { place: 1, tied: false },
  ...overrides,
});

const history =
  (rooms: HistoryRoom[], totals = { drafts: rooms.length, wins: 1 }) =>
  async (): Promise<HistoryResponse> => ({ totals, rooms });

/** The card for the room with `code`: one link. */
const card = (code: string) => screen.findByRole("link", { name: new RegExp(code) });

test("shows the totals, and links each draft's card to its room", async () => {
  render(DraftHistory, { load: history([room({})]) });

  const link = await card("K7MPQ2");
  const stat = (label: string) => screen.getByText(label).nextElementSibling?.textContent;
  expect([stat("Drafts"), stat("Wins")]).toEqual(["1", "1"]);
  expect(link.getAttribute("href")).toBe("/vote/K7MPQ2");
  expect(within(link).getByText("With Ben and Cal")).toBeTruthy();
  expect(within(link).getByText("1st")).toBeTruthy();
});

test.each([
  { playersPick: { place: 1, tied: false }, text: "1st" },
  { playersPick: { place: 1, tied: true }, text: "Tied for 1st" },
  { playersPick: { place: 2, tied: false }, text: "2nd" },
  { playersPick: { place: 3, tied: true }, text: "Tied for 3rd" },
  { playersPick: { place: 4, tied: false }, text: "4th" },
])("says $text", async ({ playersPick, text }) => {
  render(DraftHistory, { load: history([room({ playersPick })]) });

  expect(within(await card("K7MPQ2")).getByText(text)).toBeTruthy();
});

test.each([
  { visibility: "private", label: "Private" },
  { visibility: "public", label: "Public" },
] as const)("marks a $visibility room beside its code", async ({ visibility, label }) => {
  render(DraftHistory, { load: history([room({ visibility })]) });

  expect(within(await card("K7MPQ2")).getByText(label)).toBeTruthy();
});

test.each([
  { genres: [], pills: ["Any genre"] },
  { genres: ["rock"], pills: ["Rock"] },
  { genres: ["pop", "rock"], pills: ["Pop", "Rock"] },
  { genres: ["pop", "rock", "folk", "jazz"], pills: ["Pop", "Rock", "+2"] },
] as const)("shows a room's genres as $pills", async ({ genres, pills }) => {
  render(DraftHistory, { load: history([room({ genres: [...genres] })]) });

  const list = within(await card("K7MPQ2")).getByRole("list", { name: "Genres" });
  expect(
    within(list)
      .getAllByRole("listitem")
      .map((pill) => pill.textContent?.trim()),
  ).toEqual(pills);
});

test("lists every genre in the pills' tooltip", async () => {
  render(DraftHistory, { load: history([room({ genres: ["pop", "rock", "folk"] })]) });

  const list = within(await card("K7MPQ2")).getByRole("list", { name: "Genres" });
  expect(list.getAttribute("title")).toBe("Pop, Rock, Folk");
});

test("says voting is open until it ends", async () => {
  render(DraftHistory, {
    load: history([room({ status: "voting", playersPick: null })]),
  });

  expect(within(await card("K7MPQ2")).getByText(/Voting\s+open/)).toBeTruthy();
});

test("says what will show before any draft finishes", async () => {
  render(DraftHistory, {
    load: history([], { drafts: 0, wins: 0 }),
  });

  expect(await screen.findByText(/Your finished drafts show here/)).toBeTruthy();
});

test("shows an error when it can't load", async () => {
  render(DraftHistory, { load: () => Promise.reject(apiError(403, "not_signed_in")) });

  expect(await screen.findByRole("alert")).toBeTruthy();
});
