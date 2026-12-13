import type { Json } from "./queries/rooms.queries.ts";

/** Game values are plain JSON, but interfaces don't say so to PgTyped's `Json` type. */
export function toJson(value: object): Json {
  return value as Json;
}
