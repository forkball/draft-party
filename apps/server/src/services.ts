import { createGuestTokens, type GuestTokens } from "./auth/guest-token.ts";
import type { Config } from "./config.ts";
import { createPool, type Pool } from "./db/pool.ts";
import { createOriginCheck } from "./origins.ts";
import { RoomEvents } from "./rooms/events.ts";
import { createRoomService, type RoomService } from "./rooms/service.ts";

/**
 * Everything the API is made of, independent of how it's reached. The HTTP app
 * (`http/`) and, later, the room server both take these, so neither creates its
 * own copy of the pool or the room service. Nothing here imports Fastify.
 */
export interface Services {
  config: Config;
  /** Epoch milliseconds. Tests pass a fake one. */
  clock: () => number;
  db: Pool;
  tokens: GuestTokens;
  /** Whether a browser on this origin may call the API (CORS now, the socket handshake later). */
  isAllowedOrigin: (origin: string | undefined) => boolean;
  rooms: RoomService;
  /** `roomChanged` after joins, leaves and settings changes. */
  roomEvents: RoomEvents;
  /** Releases what the services hold. Call once whatever uses them has stopped. */
  close(): Promise<void>;
}

export interface ServiceOptions {
  clock?: () => number;
}

export function createServices(
  config: Config,
  { clock = Date.now }: ServiceOptions = {},
): Services {
  // The pool connects lazily, so the API starts even while the database is down.
  const db = createPool(config.databaseUrl);
  const roomEvents = new RoomEvents();
  return {
    config,
    clock,
    db,
    tokens: createGuestTokens(config.guestTokenSecret, clock),
    isAllowedOrigin: createOriginCheck(config),
    rooms: createRoomService({ db, events: roomEvents }),
    roomEvents,
    async close() {
      await db.end();
    },
  };
}
