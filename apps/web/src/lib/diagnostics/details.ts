import { version } from "$app/env";

/**
 * What the error page's "For nerds" section shows: enough to find the cause, or the matching
 * log line by its id, without anything private. Players paste it into chats, so it's redacted.
 */
export interface ErrorDetails {
  /** Also in the log line, to find it. */
  id: string;
  where: "server" | "browser";
  time: string;
  /** The path only: queries can carry anything. */
  path: string;
  /** The app's build, to tell a stale tab from a bug. */
  version: string;
  /** None for an error outside a navigation, which has no response. */
  status?: number;
  /** The web server's failed API call, under which the API logged it too. */
  apiRequestId?: string;
  name?: string;
  message?: string;
  /** The top of the stack, and the causes' names and messages. */
  stack?: string;
  userAgent?: string;
}

const STACK_LINES = 8;
const MAX_TEXT = 300;

/** Removes what could identify someone or let a reader act as them. */
export function redact(text: string): string {
  return (
    text
      // Query strings and fragments, which can hold tokens.
      .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"')]*/g, "$1?…")
      .replace(/\bBearer\s+\S+/gi, "Bearer …")
      // JWTs, as the guest and account tokens are.
      .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "<token>")
      // Ending in letters, so package versions in paths ("svelte@5.57.3") stay.
      .replace(/[\w.+-]+@[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z]{2,}\b/gi, "<email>")
      // pnpm's store paths are long and say nothing the package name doesn't.
      .replace(/[^\s(]*node_modules\/\.pnpm\/[^/]+\/node_modules\//g, "node_modules/")
  );
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);

/** The name, message and short stack of something thrown, redacted. */
export function describeThrown(thrown: unknown): Pick<ErrorDetails, "name" | "message" | "stack"> {
  // The error hooks must never throw, and a thrown value can be anything.
  try {
    return describe(thrown);
  } catch {
    return { name: "unknown" };
  }
}

function describe(thrown: unknown): Pick<ErrorDetails, "name" | "message" | "stack"> {
  if (!(thrown instanceof Error))
    return { name: typeof thrown, message: clip(redact(String(thrown)), MAX_TEXT) };
  const lines = (thrown.stack ?? "").split("\n").filter((line) => /^\s+at /.test(line));
  const causes: string[] = [];
  let cause = thrown.cause;
  for (let depth = 0; cause !== undefined && depth < 3; depth++) {
    causes.push(
      cause instanceof Error
        ? `Caused by ${cause.name}: ${cause.message}`
        : // eslint-disable-next-line @typescript-eslint/no-base-to-string -- a cause can be any value, and String() is all any value offers, as for a thrown non-Error above
          `Caused by ${String(cause)}`,
    );
    cause = cause instanceof Error ? cause.cause : undefined;
  }
  const stack = [...lines.slice(0, STACK_LINES).map((line) => line.trim()), ...causes];
  return {
    name: thrown.name,
    message: clip(redact(thrown.message), MAX_TEXT),
    stack: stack.length > 0 ? clip(redact(stack.join("\n")), 2000) : undefined,
  };
}

/**
 * The details of an error, for the error page and the logs. `thrown` is described only when
 * it's unexpected: an `error()` SvelteKit already describes is passed as `message` instead.
 */
export function makeDetails({
  where,
  path,
  status,
  thrown,
  ...extra
}: Pick<ErrorDetails, "where" | "path" | "status"> & {
  thrown?: unknown;
} & Partial<ErrorDetails>): ErrorDetails {
  return {
    id: errorId(),
    where,
    time: new Date().toISOString(),
    path,
    version,
    status,
    ...extra,
    ...(thrown === undefined ? {} : describeThrown(thrown)),
  };
}

/** A short id, unique enough to find one error in a day's logs. */
export const errorId = () => crypto.randomUUID().slice(0, 8);

/** The details as plain text, for the page and for copying. */
export function formatDetails(details: ErrorDetails): string {
  return Object.entries(details)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([key, value]) =>
      key === "stack" ? `stack:\n${String(value)}` : `${key}: ${String(value)}`,
    )
    .join("\n");
}
