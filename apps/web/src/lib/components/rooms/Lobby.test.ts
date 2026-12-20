import {
  DEFAULT_ROOM_SETTINGS,
  MAX_PLAYERS,
  type Decade,
  type FilterArtist,
  type Genre,
  type RoomView,
} from "@draft/api";
import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { PLAYER_COLOR_KEY } from "#lib/session/player-color.ts";
import { apiError, roomView } from "../../fixtures/api.ts";
import { roomFilters } from "#lib/rooms/filters.svelte.ts";
import Lobby from "./Lobby.svelte";

// The settings load every artist's genres and decades from the API; these tests give them.
vi.mock("#lib/api/endpoints.ts", () => ({ artists: vi.fn() }));
beforeEach(() => {
  vi.spyOn(roomFilters, "load").mockResolvedValue();
});

/** The room with one player's ready changed. */
function withReady(room: RoomView, playerId: string, ready: boolean): RoomView {
  return {
    ...room,
    players: room.players.map((p) => (p.playerId === playerId ? { ...p, ready } : p)),
  };
}

/** `count` artists with these genres and decades, as the API lists them for the settings. */
const artists = (count: number, genres: Genre[], decades: Decade[] = []): FilterArtist[] =>
  Array.from({ length: count }, () => ({ genres, decades }));

function renderLobby(
  room: RoomView,
  { artists, ...overrides }: Record<string, unknown> & { artists?: readonly FilterArtist[] } = {},
) {
  roomFilters.artists = artists;
  const props = {
    room,
    shareUrl: "https://draft.example/r/K7MPQ2",
    displayUrl: "https://draft.example/r/K7MPQ2/display",
    updateSettings: vi.fn(async (patch) => ({ ...room, settings: { ...room.settings, ...patch } })),
    leave: vi.fn(async () => {}),
    setReady: vi.fn(async (ready: boolean) => withReady(room, "p2", ready)),
    setColor: vi.fn(async () => room),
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

test("links the shared display when the room has one", () => {
  const url = "https://draft.example/r/K7MPQ2/display";
  renderLobby(roomView({ settings: { ...DEFAULT_ROOM_SETTINGS, display: true } }));
  expect(screen.getByRole("link", { name: url }).getAttribute("href")).toBe("/r/K7MPQ2/display");
});

test("doesn't link a display the room doesn't have", () => {
  renderLobby(roomView());
  expect(screen.queryByText(/On the shared screen/)).toBeNull();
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
    players: [
      ...room.players,
      { playerId: "p3", displayName: "Cal", color: "green", isOwner: false, ready: true },
    ],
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
        { playerId: "p3", displayName: "Cal", color: "green", isOwner: false, ready: false },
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
    // 20 artists are enough for 2 players; 19 aren't.
    artists: [...artists(20, ["pop"]), ...artists(20, ["rock"]), ...artists(19, ["jazz"])],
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
    // 60 artists are enough for 6 players, 50 for 5.
    artists: [...artists(80, ["pop"]), ...artists(50, ["folk"]), ...artists(50, ["jazz"])],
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

test("a genre greys out the decades without enough artists in it, and a decade the genres", async () => {
  // 4 players need 40 artists.
  renderLobby(roomView(), {
    artists: [
      ...artists(40, ["rock"], [1980]),
      ...artists(20, ["pop"], [1980]),
      ...artists(40, ["pop"], [2010]),
    ],
  });
  const enabled = (name: string) =>
    !screen.getByRole<HTMLButtonElement>("button", { name }).disabled;
  expect([enabled("1980s"), enabled("2010s"), enabled("Rock"), enabled("Pop")]).toEqual([
    true,
    true,
    true,
    true,
  ]);

  await userEvent.click(screen.getByRole("button", { name: "Rock" }));
  expect([enabled("1980s"), enabled("2010s")]).toEqual([true, false]);
  expect(
    screen.getByText("Greyed-out decades don't have enough artists for 4 players in these genres."),
  ).toBeTruthy();

  await userEvent.click(screen.getByRole("button", { name: "Rock" }));
  await userEvent.click(screen.getByRole("button", { name: "2010s" }));
  expect([enabled("Rock"), enabled("Pop")]).toEqual([false, true]);
  expect(
    screen.getByText("Greyed-out genres don't have enough artists for 4 players in these decades."),
  ).toBeTruthy();
  // With no genre picked, another decade only needs enough artists on its own.
  expect(enabled("1980s")).toBe(true);
});

test("with no genres or decades to pick, there's no setting for them", () => {
  renderLobby(roomView(), { artists: [] });
  expect(screen.queryByText("Genres")).toBeNull();
  expect(screen.queryByText("Decades")).toBeNull();
});

test("when the API can't say, every genre is offered and no decade", () => {
  renderLobby(roomView(), { artists: undefined });
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Jazz" }).disabled).toBe(false);
  expect(screen.queryByText("Decades")).toBeNull();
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

test("a player says they're ready", async () => {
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

beforeEach(() => localStorage.clear());

test("shows each player's color next to their name", () => {
  renderLobby(roomView());
  const items = screen.getAllByRole("listitem");
  expect(items[0]?.querySelector("[data-color]")?.getAttribute("data-color")).toBe("blue");
  expect(items[1]?.querySelector("[data-color]")?.getAttribute("data-color")).toBe("orange");
});

test("a player sees their color picked, and other players' colors taken", () => {
  renderLobby(roomView({ you: { playerId: "p2", joined: true, isOwner: false } }));
  const picker = screen.getByRole("radiogroup", { name: "Your color" });
  const radio = (name: string | RegExp) => within(picker).getByRole("radio", { name });
  expect(radio("Orange").getAttribute("aria-checked")).toBe("true");
  expect(radio("Blue, Ana's").hasAttribute("disabled")).toBe(true);
  expect(radio("Green").hasAttribute("disabled")).toBe(false);
});

test("a player picks another color, which the device remembers for the next room", async () => {
  const room = roomView({ you: { playerId: "p2", joined: true, isOwner: false } });
  const updated = {
    ...room,
    players: room.players.map((p) => (p.playerId === "p2" ? { ...p, color: "teal" as const } : p)),
  };
  const props = renderLobby(room, { setColor: vi.fn(async () => updated) });

  await userEvent.click(screen.getByRole("radio", { name: "Teal" }));
  expect(props.setColor).toHaveBeenCalledWith("teal");
  expect(props.onchange).toHaveBeenCalledWith(updated);
  expect(localStorage.getItem(PLAYER_COLOR_KEY)).toBe("teal");
});

test("a player sees why their color didn't change", async () => {
  const props = renderLobby(roomView({ you: { playerId: "p2", joined: true, isOwner: false } }), {
    setColor: vi.fn(async () => {
      throw apiError(409, "color_taken");
    }),
  });

  await userEvent.click(screen.getByRole("radio", { name: "Teal" }));
  expect(screen.getByText(/just took that color/)).toBeTruthy();
  expect(props.onchange).not.toHaveBeenCalled();
  expect(localStorage.getItem(PLAYER_COLOR_KEY)).toBeNull();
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
  const text = rundown!.textContent.replace(/\s+/g, " ");
  expect(text).toMatch(/Build a 5-artist festival lineup with \$50/);
  expect(text).toMatch(/20s to name a starting price/);
  expect(text).toMatch(/resets the 8s countdown/);
  expect(text).toMatch(/plays at their peak/);
  expect(text).toMatch(
    /5 rounds, openers first and headliners last\. Each round has a set number of artists/,
  );
});

test("the rundown follows the room's running order", () => {
  const room = roomView({ you: { playerId: "p2", joined: true, isOwner: false } });
  renderLobby({ ...room, settings: { ...room.settings, tierOrder: "topDown" } });

  const rundown = screen
    .getByRole("heading", { name: "How the draft works" })
    .closest("[data-slot=card]");
  expect(rundown!.textContent).toMatch(/5 rounds, headliners first and openers last\./);
});
