import type { HandleServerError } from "@sveltejs/kit/hooks";
import { version } from "$app/env";
import { describeThrown, errorId, type ErrorDetails } from "#lib/diagnostics/details.ts";

export const handleError: HandleServerError = ({ kind, error, event }) => {
  const details: ErrorDetails = {
    id: errorId(),
    where: "server",
    time: new Date().toISOString(),
    path: event.url.pathname,
    version,
    status: kind === "unknown" ? 500 : error.status,
    ...(kind === "unknown" ? describeThrown(error) : {}),
  };
  // SvelteKit logs unknown errors itself, but without the id the page shows.
  if (kind === "unknown") console.error(`[error ${details.id}]`, error);
  return { details };
};
