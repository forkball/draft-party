// The contract between the API and the web app: HTTP request schemas, response
// types and error codes, and the room server's socket events and draft view. The
// server validates what it receives with these schemas, and the web app imports
// the types.
export * from "./accounts.ts";
export * from "./admin-artists.ts";
export * from "./artist-names.ts";
export * from "./catalog.ts";
export * from "./diagnostics.ts";
export * from "./draft.ts";
export * from "./errors.ts";
export * from "./history.ts";
export * from "./results.ts";
export * from "./rooms.ts";
export * from "./samples.ts";
export * from "./socket.ts";
export * from "./suggestions.ts";
export * from "./voting.ts";

export interface GuestResponse {
  token: string;
  playerId: string;
}
