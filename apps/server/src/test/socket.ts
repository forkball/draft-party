import type { ClientToServerEvents, ServerToClientEvents } from "@draft/api";
import type { FastifyInstance } from "fastify";
import { io, type Socket } from "socket.io-client";
import { afterEach } from "vitest";

export type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** The origin test clients send. It's in the test environment's ALLOWED_ORIGINS. */
export const TEST_ORIGIN = "http://localhost:5173";

/** Starts `app` on a random port and returns its base URL. */
export async function listen(app: FastifyInstance): Promise<string> {
  await app.listen({ host: "127.0.0.1", port: 0 });
  const address = app.server.address();
  if (!address || typeof address === "string") throw new Error("not listening on a port");
  return `http://127.0.0.1:${address.port}`;
}

const open: ClientSocket[] = [];

// Every socket a test opened is closed after it, so a failed test doesn't leak connections.
afterEach(() => {
  for (const socket of open.splice(0)) socket.disconnect();
});

export interface ConnectOptions {
  /** `null` sends no Origin header. */
  origin?: string | null;
  transport?: "websocket" | "polling";
}

/** A client that hasn't connected yet. */
export function client(
  url: string,
  token: string | undefined,
  { origin = TEST_ORIGIN, transport = "websocket" }: ConnectOptions = {},
): ClientSocket {
  const socket: ClientSocket = io(url, {
    auth: token === undefined ? {} : { token },
    extraHeaders: origin === null ? {} : { origin },
    transports: [transport],
    forceNew: true,
    reconnection: false,
    autoConnect: false,
  });
  open.push(socket);
  return socket;
}

/** Connects, resolving once connected and rejecting with the `connect_error`. */
export function connect(
  url: string,
  token: string | undefined,
  options?: ConnectOptions,
): Promise<ClientSocket> {
  const socket = client(url, token, options);
  return new Promise((resolve, reject) => {
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
    socket.connect();
  });
}

/** Records every server event a socket receives, by name. */
export function record(socket: ClientSocket) {
  const received: { event: string; payload: unknown }[] = [];
  socket.onAny((event: string, payload: unknown) => received.push({ event, payload }));
  return {
    received,
    /** The payloads of one event, in order. */
    of<E extends keyof ServerToClientEvents>(event: E): Parameters<ServerToClientEvents[E]>[0][] {
      return received.filter((r) => r.event === event).map((r) => r.payload as never);
    },
  };
}

/** The next `event` the socket receives. */
export function next<E extends keyof ServerToClientEvents>(
  socket: ClientSocket,
  event: E,
  timeoutMs = 2_000,
): Promise<Parameters<ServerToClientEvents[E]>[0]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`no ${event} within ${timeoutMs}ms`)),
      timeoutMs,
    );
    socket.once(event, ((payload: Parameters<ServerToClientEvents[E]>[0]) => {
      clearTimeout(timer);
      resolve(payload);
    }) as never);
  });
}

/** Lets in-flight messages arrive, before checking that something wasn't sent. */
export function settle(ms = 150): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
