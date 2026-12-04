/**
 * The web server's logs: one JSON object per line, like the API's, so Vercel's log search can
 * find a field (`"id":"ab12cd34"`) and the two apps' logs read alike. Server only: these
 * carry stacks and causes that the error page redacts.
 */
export function logError(msg: string, fields: Record<string, unknown> = {}): void {
  let line: string;
  try {
    line = JSON.stringify({ level: "error", msg, ...fields, err: serializeError(fields.err) });
  } catch {
    // A field that won't serialize (a cycle) still leaves a line to find.
    line = JSON.stringify({ level: "error", msg, unserializable: true });
  }
  console.error(line);
}

/** Errors, with their causes, as plain objects: `JSON.stringify` drops all of it otherwise. */
export function serializeError(error: unknown, depth = 0): unknown {
  if (!(error instanceof Error)) return error;
  return {
    name: error.name,
    message: error.message,
    stack: error.stack,
    // Like `ApiError`'s status and code.
    ...Object.fromEntries(Object.entries(error)),
    cause:
      depth < 3 && error.cause !== undefined ? serializeError(error.cause, depth + 1) : undefined,
  };
}
