// The HTTP contract between the API and the web app: request schemas, response
// types and error codes. The server validates requests with these schemas, and
// the web app imports the types.
export * from "./errors.ts";
export * from "./rooms.ts";

export interface GuestResponse {
  token: string;
  playerId: string;
}

export interface MeResponse {
  playerId: string;
}
