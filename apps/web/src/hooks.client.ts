import type { HandleClientError } from "@sveltejs/kit/hooks";
import { version } from "$app/env";
import { describeThrown, errorId, type ErrorDetails } from "#lib/diagnostics/details.ts";

export const handleError: HandleClientError = ({ kind, error, event }) => {
  const details: ErrorDetails = {
    id: errorId(),
    where: "browser",
    time: new Date().toISOString(),
    path: event.url.pathname,
    version,
    status: kind === "unknown" ? 500 : error.status,
    ...(kind === "unknown" ? describeThrown(error) : {}),
    userAgent: navigator.userAgent,
  };
  if (kind === "unknown") console.error(`[error ${details.id}]`, error);
  return { details };
};
