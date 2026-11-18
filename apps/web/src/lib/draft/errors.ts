import type { SocketErrorCode } from "@draft/api";

/** The room server refused a room event, like `room:start`. */
export class RoomSocketError extends Error {
  constructor(readonly code: SocketErrorCode) {
    super(code);
  }
}
