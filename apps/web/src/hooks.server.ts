import { PUBLIC_API_URL } from "$app/env/public";
import type { HandleFetch, HandleServerError } from "@sveltejs/kit/hooks";
import { version } from "$app/env";
import { describeThrown, errorId, type ErrorDetails } from "#lib/diagnostics/details.ts";
import { logError } from "#lib/server/log.ts";

const API_ORIGIN = new URL(PUBLIC_API_URL).origin;

/**
 * Every API call the web server makes gets an id the API logs it under too, so a failure
 * found in one app's logs is found in the other's. Failures are logged here, once for all
 * loads, and kept on the request for the error page.
 */
export const handleFetch: HandleFetch = async ({ event, request, fetch }) => {
  const url = new URL(request.url);
  if (url.origin !== API_ORIGIN) return fetch(request);
  const requestId = `web-${errorId()}`;
  const headers = new Headers(request.headers);
  headers.set("x-request-id", requestId);
  const started = performance.now();
  const call = {
    requestId,
    method: request.method,
    // No query: it's never needed to find the request, and could carry anything.
    api: url.pathname,
    page: event.url.pathname,
  };
  try {
    const response = await fetch(new Request(request, { headers }));
    if (response.status >= 500) {
      event.locals.apiRequestId = requestId;
      logError("API call failed", {
        ...call,
        status: response.status,
        ms: Math.round(performance.now() - started),
      });
    }
    return response;
  } catch (error) {
    event.locals.apiRequestId = requestId;
    logError("API unreachable", {
      ...call,
      ms: Math.round(performance.now() - started),
      err: error,
    });
    throw error;
  }
};

export const handleError: HandleServerError = ({ kind, error, event }) => {
  const details: ErrorDetails = {
    id: errorId(),
    where: "server",
    time: new Date().toISOString(),
    path: event.url.pathname,
    version,
    status: kind === "unknown" ? 500 : error.status,
    apiRequestId: event.locals.apiRequestId,
    ...(kind === "unknown" ? describeThrown(error) : {}),
  };
  // Every error players can't do anything about, under the id their error page shows. A 404
  // or a refused request is theirs to fix, so it isn't logged.
  if (details.status >= 500) {
    logError(kind === "unknown" ? "unexpected error" : "page failed", {
      id: details.id,
      status: details.status,
      path: details.path,
      apiRequestId: details.apiRequestId,
      ...(kind === "unknown" ? { err: error } : { message: error.message }),
    });
  }
  return { details };
};
