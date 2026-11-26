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
  playersPick: { winners: ["Ana"], youWon: true },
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
  expect(within(link).getByText("You won")).toBeTruthy();
});

test.each([
  { playersPick: { winners: ["Ben"], youWon: false }, text: "Ben won" },
  { playersPick: { winners: ["Ana", "Ben"], youWon: true }, text: "You shared the win" },
  { playersPick: { winners: ["Ben", "Cal"], youWon: false }, text: "Ben and Cal shared the win" },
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
  { genres: [], text: "Any genre", title: "Any genre" },
  { genres: ["rock"], text: "Rock", title: "Rock" },
  { genres: ["pop", "rock", "folk"], text: "Pop +2", title: "Pop, Rock, Folk" },
] as const)("shows a room's genres as $text", async ({ genres, text, title }) => {
  render(DraftHistory, { load: history([room({ genres: [...genres] })]) });

  // The title has every genre, for when the line cuts them short.
  const shown = within(await card("K7MPQ2")).getByTitle(title);
  expect(shown.textContent?.replace(/\s+/g, " ").trim()).toBe(`Genres: ${text}`);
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
