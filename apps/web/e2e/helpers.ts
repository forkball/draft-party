import type {
  ClientToServerEvents,
  DraftView,
  GuestResponse,
  RoomJoinAck,
  RoomSettingsPatch,
  ServerToClientEvents,
} from "@draft/api";
import { expect, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { io, type Socket } from "socket.io-client";

// Shared by the tests that need a room or a whole draft without clicking
// through them: guests made over the API, and drafts played over the room
// server, the way the web app plays them.

const API_URL = "http://localhost:8080";
const WEB_URL = "http://localhost:5173";

type RoomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface Player extends GuestResponse {
  name: string;
}

export async function guest(request: APIRequestContext, name: string): Promise<Player> {
  const response = await request.post(`${API_URL}/api/guests`);
  expect(response.ok()).toBe(true);
  return { ...(await response.json()), name };
}

/**
 * A room in the lobby: the first player creates it, and the others join and say
 * they're ready, so the owner can start the draft. Returns its code.
 */
export async function lobby(
  request: APIRequestContext,
  [owner, ...others]: Player[],
  settings: RoomSettingsPatch = {},
): Promise<string> {
  const created = await request.post(`${API_URL}/api/rooms`, {
    headers: auth(owner!),
    data: { displayName: owner!.name, settings },
  });
  expect(created.ok()).toBe(true);
  const { code } = await created.json();
  await joinReady(request, code, others);
  return code;
}

const auth = (player: Player) => ({ authorization: `Bearer ${player.token}` });

/** Joins each player to the lobby of room `code`, and says they're ready. */
export async function joinReady(request: APIRequestContext, code: string, players: Player[]) {
  for (const player of players) {
    const joined = await request.post(`${API_URL}/api/rooms/${code}/players`, {
      headers: auth(player),
      data: { displayName: player.name },
    });
    expect(joined.ok()).toBe(true);
    const ready = await request.patch(`${API_URL}/api/rooms/${code}/players/me`, {
      headers: auth(player),
      data: { ready: true },
    });
    expect(ready.ok()).toBe(true);
  }
}

function connect(player: Player): RoomSocket {
  // The room server checks the Origin header, as it does for browsers.
  return io(API_URL, {
    auth: { token: player.token },
    transports: ["websocket"],
    extraHeaders: { origin: WEB_URL },
  });
}

/**
 * Starts the draft as the first player, the owner, and plays it as fast as the
 * rules allow: each opener opens at $1, and everyone else passes, so every lot
 * ends at once and the draft only waits for the breaks between lots.
 */
export async function playDraft(code: string, players: Player[]) {
  const sockets = players.map(connect);
  const done = new Promise<void>((resolve) => {
    sockets.forEach((socket, i) => {
      const me = players[i]!.playerId;
      const act = (view: DraftView) => {
        if (view.phase === "complete") return resolve();
        const lot = view.lot;
        if (!lot) return;
        if (lot.phase === "opening" && lot.openerId === me) {
          socket.emit("draft:open", { code, amount: 1 }, () => {});
        } else if (
          lot.phase === "bidding" &&
          lot.highBid?.playerId !== me &&
          !lot.passed.includes(me)
        ) {
          socket.emit("draft:pass", { code }, () => {});
        }
      };
      socket.on("draft:started", ({ draft }) => act(draft.view));
      socket.on("draft:update", ({ view }) => act(view));
    });
  });
  await Promise.all(
    sockets.map(
      (socket) =>
        new Promise<RoomJoinAck>((resolve) => socket.emit("room:join", { code }, resolve)),
    ),
  );
  await new Promise((resolve) => sockets[0]!.emit("room:start", { code }, resolve));
  await done;
  sockets.forEach((socket) => socket.disconnect());
}

/**
 * Ends naming after a draft: each player saves their name in `names`, or skips. Voting opens
 * once they all have, instead of when the time runs out.
 */
export async function nameFestivals(
  request: APIRequestContext,
  code: string,
  players: Player[],
  names: Record<string, string> = {},
) {
  for (const player of players) {
    const named = await request.patch(`${API_URL}/api/rooms/${code}/lineups/me`, {
      headers: { authorization: `Bearer ${player.token}` },
      data: { lineupName: names[player.name] ?? null },
    });
    expect(named.ok()).toBe(true);
  }
}

/** A browser for `player`, signed in with their guest token. */
export async function browserFor(browser: Browser, player?: Player): Promise<Page> {
  const context = await browser.newContext();
  if (player) {
    await context.addInitScript(
      (token) => localStorage.setItem("draft-party:guest-token", token),
      player.token,
    );
  }
  return context.newPage();
}
