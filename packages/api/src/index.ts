// The HTTP contract between the API and the web app: request schemas, response
// types and error codes. The server validates requests with these schemas, and
// the web app imports the types.
export * from "./errors.ts";
export * from "./rooms.ts";

export interface GuestResponse {
  token: string;
  guestId: string;
}

export interface MeResponse {
  guestId: string;
}
