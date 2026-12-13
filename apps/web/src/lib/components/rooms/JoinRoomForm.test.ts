import { PLAYER_COLORS, type ErrorCode } from "@draft/api";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { apiError, roomView } from "../../fixtures/api.ts";
import JoinRoomForm from "./JoinRoomForm.svelte";

beforeEach(() => localStorage.clear());

const visitor = () => roomView({ you: { playerId: "p9", joined: false, isOwner: false } });

test("joins with the name entered", async () => {
  const joined = roomView({ you: { playerId: "p2", joined: true, isOwner: false } });
  const join = vi.fn(async () => joined);
  const onjoined = vi.fn();
  render(JoinRoomForm, { room: visitor(), join, onjoined });

  await userEvent.type(screen.getByLabelText("Your name"), "Cy");
  await userEvent.click(screen.getByRole("button", { name: "Join" }));

  expect(join).toHaveBeenCalledWith("Cy");
  expect(onjoined).toHaveBeenCalledWith(joined);
});

test.each<[ErrorCode, number, RegExp]>([
  ["name_taken", 409, /already has that name/],
  ["room_full", 409, /room is full/],
  ["room_locked", 409, /draft has already started/],
  ["validation_failed", 400, /isn't right/],
])("shows a readable message for %s", async (code, status, message) => {
  const join = vi.fn(() => Promise.reject(apiError(status, code)));
  render(JoinRoomForm, { room: visitor(), join, onjoined: vi.fn() });

  await userEvent.type(screen.getByLabelText("Your name"), "Ana");
  await userEvent.click(screen.getByRole("button", { name: "Join" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(message);
});

test("says the room is full instead of showing the form", () => {
  const players = ["A", "B", "C", "D"].map((name, i) => ({
    playerId: `p${i}`,
    displayName: name,
    color: PLAYER_COLORS[i]!,
    isOwner: i === 0,
    ready: true,
  }));
  render(JoinRoomForm, {
    room: roomView({ players, you: { playerId: "p9", joined: false, isOwner: false } }),
    join: vi.fn(),
    onjoined: vi.fn(),
  });

  expect(screen.getByRole("alert").textContent).toMatch(/full/);
  expect(screen.queryByRole("button", { name: "Join" })).toBeNull();
});

test("sums up the room: how full it is, and its genres and decades", () => {
  const room = roomView({
    you: { playerId: "p9", joined: false, isOwner: false },
    settings: { ...roomView().settings, genres: ["rock"], decades: [1990] },
  });
  render(JoinRoomForm, { room, join: vi.fn(), onjoined: vi.fn() });

  const parts = [...screen.getByTestId("join-summary").children].map((part) =>
    part.textContent?.replace("·", "").trim(),
  );
  expect(parts).toEqual(["2 of 4 players", "Rock", "1990s"]);
});
