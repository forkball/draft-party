import type { ClientErrorReport } from "@draft/api";
import type { ErrorDetails } from "./details.ts";

/** A page in a loop shouldn't send more than this; the API also limits each IP. */
const MAX_REPORTS = 5;

export interface Reporter {
  report(details: ErrorDetails, kind: ClientErrorReport["kind"]): void;
}

/**
 * Sends errors from this browser to the API, which logs them: no server sees them otherwise.
 * Each once, a few per page at most, and never in the way: a report that fails is dropped.
 */
export function createReporter({
  apiUrl,
  fetchFn = (...args) => fetch(...args),
}: {
  apiUrl: string;
  fetchFn?: typeof fetch;
}): Reporter {
  const sent = new Set<string>();
  const url = `${apiUrl.replace(/\/+$/, "")}/api/client-errors`;

  return {
    report(details, kind) {
      if (sent.has(details.id) || sent.size >= MAX_REPORTS) return;
      sent.add(details.id);
      try {
        void fetchFn(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(toReport(details, kind)),
          // So it still goes when the error sends the player elsewhere.
          keepalive: true,
        }).catch(() => {});
      } catch {
        // Reporting must never add an error of its own.
      }
    },
  };
}

/** One line: the API refuses line breaks where a log line could be faked. */
const oneLine = (text: string | undefined, max: number) =>
  text === undefined ? undefined : text.replace(/\p{Cc}+/gu, " ").slice(0, max);

export function toReport(
  details: ErrorDetails,
  kind: ClientErrorReport["kind"],
): ClientErrorReport {
  return {
    id: details.id,
    kind,
    time: details.time,
    path: oneLine(details.path, 300)!,
    version: oneLine(details.version, 64)!,
    // Errors outside a navigation have no response, so no status.
    status: kind === "navigation" ? details.status : undefined,
    name: oneLine(details.name, 100),
    message: oneLine(details.message, 500),
    stack: details.stack?.replace(/[^\P{Cc}\n]+/gu, " ").slice(0, 3000),
    userAgent: oneLine(details.userAgent, 400),
  };
}

/**
 * Whether an error that reached the window came from the app's own scripts, not an extension
 * or a script another site injected, which would only be noise.
 */
export function isOurs(
  origin: string,
  { filename, error }: { filename?: string; error?: unknown },
) {
  if (filename) return filename.startsWith(origin);
  return error instanceof Error && (error.stack ?? "").includes(origin);
}
