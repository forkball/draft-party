import { MAX_PLAYERS, type RoomView } from "@draft/api";
import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { apiError, roomView } from "./fixtures.ts";
import Lobby from "./Lobby.svelte";

/** The room with one player's ready changed. */
function withReady(room: RoomView, playerId: string, ready: boolean): RoomView {
  return {
    ...room,
    players: room.players.map((p) => (p.playerId === playerId ? { ...p, ready } : p)),
  };
}

function renderLobby(room: RoomView, overrides: Record<string, unknown> = {}) {
  const props = {
    room,
    shareUrl: "https://draft.example/r/K7MPQ2",
    updateSettings: vi.fn(async (patch) => ({ ...room, settings: { ...room.settings, ...patch } })),
    leave: vi.fn(async () => {}),
    setReady: vi.fn(async (ready: boolean) => withReady(room, "p2", ready)),
    deleteRoom: vi.fn(async () => {}),
    onchange: vi.fn(),
    onleft: vi.fn(),
    ondeleted: vi.fn(),
    ...overrides,
  };
  render(Lobby, props);
  return props;
}

test("shows the code, and the players with the owner's badge", () => {
  renderLobby(roomView());

  expect(screen.getByText("K7MPQ2")).toBeTruthy();
  const items = screen.getAllByRole("listitem");
  expect(items[0]?.textContent).toMatch(/Ana\s*Owner/);
  expect(items[1]?.textContent).not.toMatch(/Owner/);
  expect(screen.getAllByText("Open seat")).toHaveLength(2);
});

test("the owner can edit settings and saves only what changed", async () => {
  const props = renderLobby(roomView());

  const save = screen.getByRole<HTMLButtonElement>("button", { name: "Save settings" });
  expect(save.disabled).toBe(true);
  await userEvent.clear(screen.getByLabelText(/Budget/));
  await userEvent.type(screen.getByLabelText(/Budget/), "75");
  await userEvent.click(save);

  expect(props.updateSettings).toHaveBeenCalledWith({ budget: 75 });
  expect(props.onchange).toHaveBeenCalled();
});

test("the owner can change the player limit, but not below who's in", async () => {
  const room = roomView();
  const props = renderLobby({
    ...room,
    players: [...room.players, { playerId: "p3", displayName: "Cal", isOwner: false, ready: true }],
  });

  const field = screen.getByLabelText<HTMLInputElement>("Max players");
  expect(field.min).toBe("3");
  expect(field.max).toBe(String(MAX_PLAYERS));
  await userEvent.clear(field);
  await userEvent.type(field, "3");
  await userEvent.click(screen.getByRole("button", { name: "Save settings" }));

  expect(props.updateSettings).toHaveBeenCalledWith({ maxPlayers: 3 });
});

test("the owner sees why a save failed", async () => {
  renderLobby(roomView(), {
    updateSettings: vi.fn(() => Promise.reject(apiError(409, "room_locked"))),
  });

  await userEvent.click(screen.getByLabelText(/Public/));
  await userEvent.click(screen.getByRole("button", { name: "Save settings" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/draft has already started/);
});

test("the owner gets a Start button, enabled with 2 or more players", async () => {
  const start = vi.fn(async () => {});
  renderLobby(roomView(), { start });

  await userEvent.click(screen.getByRole("button", { name: "Start the draft" }));
  expect(start).toHaveBeenCalledOnce();
});

test("Start stays off with fewer than 2 players", () => {
  const room = roomView();
  renderLobby({ ...room, players: room.players.slice(0, 1) }, { start: vi.fn() });

  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Start the draft" }).disabled).toBe(
    true,
  );
  expect(screen.getByText(/at least 2 players/)).toBeTruthy();
});

test("Start stays off until every player is ready, and says who it's waiting for", () => {
  const room = roomView();
  renderLobby(
    {
      ...withReady(room, "p2", false),
      players: [
        ...withReady(room, "p2", false).players,
        { playerId: "p3", displayName: "Cal", isOwner: false, ready: false },
      ],
    },
    { start: vi.fn() },
  );

  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Start the draft" }).disabled).toBe(
    true,
  );
  expect(screen.getByText("Waiting for Ben and Cal to be ready.")).toBeTruthy();
  const items = screen.getAllByRole("listitem");
  expect(items[1]?.textContent).toMatch(/Ben\s*Not ready/);
});

test("Start stays off until starting is wired up", () => {
  renderLobby(roomView());

  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Start the draft" }).disabled).toBe(
    true,
  );
});

test("the owner can delete the room after confirming", async () => {
  const props = renderLobby(roomView());

  await userEvent.click(screen.getByRole("button", { name: "Delete room" }));
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toMatch(/Delete room K7MPQ2\?/);
  expect(props.deleteRoom).not.toHaveBeenCalled();

  await userEvent.click(within(dialog).getByRole("button", { name: "Delete room" }));
  expect(props.deleteRoom).toHaveBeenCalledOnce();
  expect(props.ondeleted).toHaveBeenCalledOnce();
});

test("keeping the room deletes nothing", async () => {
  const props = renderLobby(roomView());

  await userEvent.click(screen.getByRole("button", { name: "Delete room" }));
  await userEvent.click(await screen.findByRole("button", { name: "Keep room" }));
  expect(props.deleteRoom).not.toHaveBeenCalled();
});

test("the owner sees why deleting failed, and stays in the room", async () => {
  const props = renderLobby(roomView(), {
    deleteRoom: vi.fn(() => Promise.reject(apiError(409, "room_locked"))),
  });

  await userEvent.click(screen.getByRole("button", { name: "Delete room" }));
  await userEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete room" }),
  );
  expect((await screen.findByRole("alert")).textContent).toMatch(/draft has already started/);
  expect(props.ondeleted).not.toHaveBeenCalled();
});

test("the owner picks genres, and they're saved in the catalog's order", async () => {
  const props = renderLobby(roomView());

  const jazz = screen.getByRole("button", { name: "Jazz" });
  expect(jazz.getAttribute("aria-pressed")).toBe("false");
  await userEvent.click(jazz);
  await userEvent.click(screen.getByRole("button", { name: "Hip-hop" }));
  expect(jazz.getAttribute("aria-pressed")).toBe("true");
  await userEvent.click(screen.getByRole("button", { name: "Save settings" }));

  expect(props.updateSettings).toHaveBeenCalledWith({ genres: ["hip-hop", "jazz"] });
});

test("toggling a genre back on and off leaves nothing to save", async () => {
  renderLobby(roomView());

  const rock = screen.getByRole("button", { name: "Rock" });
  await userEvent.click(rock);
  await userEvent.click(rock);

  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save settings" }).disabled).toBe(
    true,
  );
});

test("only the genres a room can pick are offered, plus any the room already has", async () => {
  renderLobby(roomView({ settings: { ...roomView().settings, genres: ["folk"] } }), {
    genres: [
      { genre: "pop", maxPlayers: 8 },
      { genre: "rock", maxPlayers: 8 },
    ],
  });

  const offered = screen
    .getAllByRole("button", { pressed: false })
    .concat(screen.getAllByRole("button", { pressed: true }))
    .map((button) => button.textContent?.trim());
  expect(offered.sort()).toEqual(["Folk", "Pop", "Rock"]);
});

test("genres too small for the player limit are greyed out, unless the room has them", async () => {
  const room = roomView({ settings: { ...roomView().settings, maxPlayers: 6, genres: ["folk"] } });
  renderLobby(room, {
    genres: [
      { genre: "pop", maxPlayers: 8 },
      { genre: "folk", maxPlayers: 5 },
      { genre: "jazz", maxPlayers: 5 },
    ],
  });

  const enabled = (name: string) =>
    !screen.getByRole<HTMLButtonElement>("button", { name }).disabled;
  expect([enabled("Pop"), enabled("Folk"), enabled("Jazz")]).toEqual([true, true, false]);
  expect(
    screen.getByText("Greyed-out genres don't have enough artists for 6 players."),
  ).toBeTruthy();

  await userEvent.click(screen.getByRole("button", { name: "Folk" }));
  // A smaller limit makes room for jazz.
  const limit = screen.getByRole("spinbutton", { name: /Max players/ });
  await userEvent.clear(limit);
  await userEvent.type(limit, "5");
  expect(enabled("Jazz")).toBe(true);
  expect(screen.queryByText(/Greyed-out genres/)).toBeNull();
});

test("with no genres to pick, there's no genre setting", () => {
  renderLobby(roomView(), { genres: [] });
  expect(screen.queryByText("Genres")).toBeNull();
});

test("other players see read-only settings, no Start button, and can leave", async () => {
  const props = renderLobby(roomView({ you: { playerId: "p2", joined: true, isOwner: false } }), {
    start: vi.fn(),
  });

  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("spinbutton")).toBeNull();
  expect(screen.queryByRole("button", { name: "Save settings" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Start the draft" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete room" })).toBeNull();
  expect(screen.getByText("$30")).toBeTruthy();
  expect(screen.getByText("Max players").nextElementSibling?.textContent).toBe("4");
  expect(screen.getByText("Any genre")).toBeTruthy();

  await userEvent.click(screen.getByRole("button", { name: "Leave room" }));
  expect(props.leave).toHaveBeenCalledOnce();
  expect(props.onleft).toHaveBeenCalledOnce();
});

test("a player says they're ready, and can take it back", async () => {
  const room = withReady(
    roomView({ you: { playerId: "p2", joined: true, isOwner: false } }),
    "p2",
    false,
  );
  const props = renderLobby(room);

  await userEvent.click(screen.getByRole("button", { name: "I'm ready" }));
  expect(props.setReady).toHaveBeenCalledWith(true);
  expect(props.onchange).toHaveBeenCalledWith(withReady(room, "p2", true));
});

test("a ready player sees Not ready, to take it back", async () => {
  const props = renderLobby(roomView({ you: { playerId: "p2", joined: true, isOwner: false } }));

  expect(screen.getByText("Waiting for the owner to start the draft.")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Not ready" }));
  expect(props.setReady).toHaveBeenCalledWith(false);
});

test("explains how the draft works, with the room's own numbers", () => {
  const room = roomView({ you: { playerId: "p2", joined: true, isOwner: false } });
  renderLobby({
    ...room,
    settings: { ...room.settings, budget: 50, openTimeoutSec: 20, bidTimeoutSec: 8 },
  });

  const rundown = screen
    .getByRole("heading", { name: "How the draft works" })
    .closest("[data-slot=card]");
  expect(rundown).toBeTruthy();
  const text = rundown!.textContent!.replace(/\s+/g, " ");
  expect(text).toMatch(/Build a 5-artist festival lineup with \$50/);
  expect(text).toMatch(/20s to name a starting price/);
  expect(text).toMatch(/resets the 8s countdown/);
  expect(text).toMatch(/If everyone else skipped, the last player can claim them for free/);
  expect(text).toMatch(/You get 5 skips a draft/);
  expect(text).toMatch(/plays at their peak/);
});
