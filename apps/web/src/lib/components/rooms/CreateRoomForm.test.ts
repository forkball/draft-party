import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { roomFilters } from "#lib/rooms/filters.svelte.ts";
import { beforeEach, expect, test, vi } from "vitest";
import { DISPLAY_NAME_KEY } from "#lib/session/display-name.ts";
import { PLAYER_COLOR_KEY } from "#lib/session/player-color.ts";
import CreateRoomForm from "./CreateRoomForm.svelte";
import { apiError, roomView } from "../../fixtures/api.ts";

// The settings load every artist's genres and decades from the API; these tests give them.
vi.mock("#lib/api/endpoints.ts", () => ({ artists: vi.fn() }));
beforeEach(() => {
  roomFilters.artists = undefined;
  vi.spyOn(roomFilters, "load").mockResolvedValue();
});

beforeEach(() => localStorage.clear());

test("creates a private room with the default settings, and remembers the name", async () => {
  const room = roomView();
  const create = vi.fn(async () => room);
  const oncreated = vi.fn();
  render(CreateRoomForm, { create, oncreated });

  await userEvent.type(screen.getByLabelText("Your name"), "Ana");
  await userEvent.click(screen.getByRole("button", { name: "Create room" }));

  expect(create).toHaveBeenCalledWith({ displayName: "Ana" });
  expect(oncreated).toHaveBeenCalledWith(room);
  expect(localStorage.getItem(DISPLAY_NAME_KEY)).toBe("Ana");
});

test("starts with the remembered name, and sends only the settings that changed", async () => {
  localStorage.setItem(DISPLAY_NAME_KEY, "Ana");
  const create = vi.fn(async () => roomView());
  render(CreateRoomForm, { create, oncreated: vi.fn() });

  expect(screen.getByLabelText<HTMLInputElement>("Your name").value).toBe("Ana");
  await userEvent.click(screen.getByLabelText("Another screen"));
  const toggle = screen.getByRole("button", { name: /More settings/ });
  expect(toggle.textContent).not.toMatch(/change/);
  await userEvent.click(toggle);
  await userEvent.click(screen.getByLabelText(/Public/));
  await userEvent.click(screen.getByLabelText("Headliners first"));
  await userEvent.clear(screen.getByLabelText(/Budget/));
  await userEvent.type(screen.getByLabelText(/Budget/), "50");
  // Folding the settings away keeps what was changed, and counts only what's folded.
  await userEvent.click(toggle);
  expect(toggle.textContent).toMatch(/3 changes/);
  await userEvent.click(screen.getByRole("button", { name: "Create room" }));

  expect(create).toHaveBeenCalledWith({
    displayName: "Ana",
    settings: { visibility: "public", display: true, tierOrder: "topDown", budget: 50 },
  });
});

test("on the shared screen, creates a room it hosts: no name, and the display is on", async () => {
  localStorage.setItem(DISPLAY_NAME_KEY, "Ana");
  const create = vi.fn(async () => roomView());
  render(CreateRoomForm, { create, oncreated: vi.fn() });

  // Picking another screen first, then this one, leaves no setting behind.
  await userEvent.click(screen.getByLabelText("Another screen"));
  await userEvent.click(screen.getByLabelText("Here"));
  expect(screen.getByRole("radiogroup").getAttribute("aria-describedby")).toBeTruthy();
  expect(screen.getByText(/hosts and shows the draft/)).toBeTruthy();
  expect(screen.queryByLabelText("Your name")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Create room" }));

  expect(create).toHaveBeenCalledWith({});
});

test("asks once where everyone watches, and the settings don't ask again", async () => {
  render(CreateRoomForm, { create: vi.fn(), oncreated: vi.fn() });
  const watch = screen.getByRole("radiogroup", { name: "Where does everyone watch?" });
  expect(screen.getByLabelText<HTMLButtonElement>("Phones").getAttribute("aria-checked")).toBe(
    "true",
  );
  expect(watch.querySelectorAll("[role=radio]")).toHaveLength(3);
  await userEvent.click(screen.getByRole("button", { name: /More settings/ }));
  expect(screen.queryByRole("checkbox", { name: /shared screen/ })).toBeNull();
});

test("asks for the color this device remembers", async () => {
  localStorage.setItem(PLAYER_COLOR_KEY, "purple");
  const create = vi.fn(async () => roomView());
  render(CreateRoomForm, { create, oncreated: vi.fn() });

  await userEvent.type(screen.getByLabelText("Your name"), "Ana");
  await userEvent.click(screen.getByRole("button", { name: "Create room" }));
  expect(create).toHaveBeenCalledWith({ displayName: "Ana", color: "purple" });
});

test("shows a readable error and lets the player try again", async () => {
  const create = vi.fn(() => Promise.reject(apiError(429, "rate_limited")));
  render(CreateRoomForm, { create, oncreated: vi.fn() });

  await userEvent.type(screen.getByLabelText("Your name"), "Ana");
  await userEvent.click(screen.getByRole("button", { name: "Create room" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/Too many tries/);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Create room" }).disabled).toBe(
    false,
  );
});

test("says why a player who's already in an open room can't create another", async () => {
  const create = vi.fn(() => Promise.reject(apiError(409, "already_in_room")));
  render(CreateRoomForm, { create, oncreated: vi.fn() });

  await userEvent.type(screen.getByLabelText("Your name"), "Ana");
  await userEvent.click(screen.getByRole("button", { name: "Create room" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/already in an open room/);
});

test("shows where everyone watches, players, genres and decades up front, and folds the rest away", async () => {
  roomFilters.artists = Array.from({ length: 80 }, () => ({ genres: ["rock"], decades: [1980] }));
  render(CreateRoomForm, { create: vi.fn(), oncreated: vi.fn() });
  expect(screen.getByLabelText(/Max players/)).toBeTruthy();
  expect(screen.getByRole("group", { name: /Genres/ })).toBeTruthy();
  expect(screen.getByRole("group", { name: /Decades/ })).toBeTruthy();
  expect(screen.getByRole("radiogroup", { name: "Where does everyone watch?" })).toBeTruthy();
  expect(screen.queryByLabelText(/Budget/)).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: /More settings/ }));
  expect(screen.getByLabelText(/Budget/)).toBeTruthy();
});

test("tells the owner that a players-only vote ends once every player is done", async () => {
  render(CreateRoomForm, { create: vi.fn(), oncreated: vi.fn() });
  await userEvent.click(screen.getByRole("button", { name: /More settings/ }));
  expect(screen.getByText(/voting ends 10 seconds later/)).toBeTruthy();
});
