import type { AuthResponse, RoomView } from "@draft/api";
import type { FastifyInstance } from "fastify";
import type { Pool } from "../db/pool.ts";
import { buildApp, type BuildAppOptions } from "../http/app.ts";
import type { ServiceOptions } from "../services.ts";
import { createTestServices } from "./services.ts";

/**
 * Builds the HTTP app as the tests run it, on its own services. `env` overrides
 * individual variables. Closing the app also closes its services.
 */
export function buildTestApp(
  databaseUrl: string,
  env: NodeJS.ProcessEnv = {},
  options: BuildAppOptions & ServiceOptions = {},
): FastifyInstance {
  const services = createTestServices(databaseUrl, env, options);
  const app = buildApp(services, options);
  app.addHook("onClose", () => services.close());
  return app;
}

/** A guest that can call the API: its token and ID, and the IP it calls from. */
export interface TestGuest {
  token: string;
  playerId: string;
  ip: string;
}

let ip = 0;

/** Creates a guest. Each gets its own IP, so per-IP rate limits don't trip across tests. */
export async function newGuest(app: FastifyInstance): Promise<TestGuest> {
  ip++;
  const remoteAddress = `10.1.${Math.floor(ip / 250)}.${ip % 250}`;
  const response = await app.inject({ method: "POST", url: "/api/guests", remoteAddress });
  if (response.statusCode !== 201) throw new Error(`POST /api/guests: ${response.body}`);
  return { ...response.json<{ token: string; playerId: string }>(), ip: remoteAddress };
}

/** Signs `guest` up for an account, and returns the account's token and `me`. */
export async function signUp(
  app: FastifyInstance,
  guest: TestGuest,
  body: object,
): Promise<AuthResponse> {
  const response = await call(app, guest, "POST", "/api/auth/sign-up", body);
  if (response.statusCode !== 201) throw new Error(`sign-up: ${response.body}`);
  return response.json();
}

/** A new guest, signed up as `username` and calling with the account's token. */
export async function newAccount(app: FastifyInstance, username: string): Promise<TestGuest> {
  const guest = await newGuest(app);
  const { token } = await signUp(app, guest, {
    username,
    email: `${username}@example.com`,
    password: "a test password",
  });
  return { ...guest, token };
}

/** A new account, made an admin. Nothing in the API makes admins, so this sets it in the database. */
export async function newAdmin(
  app: FastifyInstance,
  pool: Pool,
  username: string,
): Promise<TestGuest> {
  const admin = await newAccount(app, username);
  await pool.query("update accounts set is_admin = true where player_id = $1", [admin.playerId]);
  return admin;
}

/** Calls the API as `guest` (or anonymously). */
export function call(
  app: FastifyInstance,
  guest: TestGuest | null,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  url: string,
  body?: unknown,
) {
  return app.inject({
    method,
    url,
    headers: guest ? { authorization: `Bearer ${guest.token}` } : {},
    ...(guest && { remoteAddress: guest.ip }),
    ...(body !== undefined && { payload: body as object }),
  });
}

/** Creates a room owned by `owner`, and returns it. */
export async function createRoom(
  app: FastifyInstance,
  owner: TestGuest,
  body: object = { displayName: "Owner" },
): Promise<RoomView> {
  const response = await call(app, owner, "POST", "/api/rooms", body);
  if (response.statusCode !== 201) throw new Error(`POST /api/rooms: ${response.body}`);
  return response.json();
}

/** Joins `guest` to the room with `code` under `displayName`. */
export async function join(
  app: FastifyInstance,
  guest: TestGuest,
  code: string,
  displayName: string,
): Promise<RoomView> {
  const response = await call(app, guest, "POST", `/api/rooms/${code}/players`, { displayName });
  if (response.statusCode !== 200) throw new Error(`join ${code}: ${response.body}`);
  return response.json();
}

/** Says the guest is ready for the draft to start, as every player must be. */
export async function ready(app: FastifyInstance, guest: TestGuest, code: string) {
  const response = await call(app, guest, "PATCH", `/api/rooms/${code}/players/me`, {
    ready: true,
  });
  if (response.statusCode !== 200) throw new Error(`ready ${code}: ${response.body}`);
}
