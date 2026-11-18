// The server stamps every snapshot and update with its clock (`serverNow`), and
// deadlines are in server time. The offset turns this device's clock into the
// server's, so countdowns end when the server's do, however wrong the local clock is.

/** How far the server's clock is ahead of this device's, in ms. */
export function serverOffset(serverNow: number, receivedAt = Date.now()): number {
  return serverNow - receivedAt;
}

/** The server's time now, from this device's clock and the offset. */
export function serverTime(offset: number): number {
  return Date.now() + offset;
}
