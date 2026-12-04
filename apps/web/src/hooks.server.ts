import { PUBLIC_API_URL } from "$app/env/public";
import type { HandleFetch, HandleServerError } from "@sveltejs/kit/hooks";
import { errorId, makeDetails } from "#lib/diagnostics/details.ts";
import { logError } from "#lib/server/log.ts";

const API_PREFIX = `${new URL(PUBLIC_API_URL).origin}/`;

/**
 * Every API call the web server makes gets an id the API logs it under too, so a failure
 * found in one app's logs is found in the other's. The last one is kept for the error page,
 * whichever way it failed, and failures the player can't fix are logged here, once for all loads.
 */
export const handleFetch: HandleFetch = async ({ event, request, fetch }) => {
  if (!request.url.startsWith(API_PREFIX)) return fetch(request);
  const requestId = `web-${errorId()}`;
  event.locals.apiRequestId = requestId;
  request.headers.set("x-request-id", requestId);
  const started = performance.now();
  const fail = (msg: string, fields: Record<string, unknown>) =>
    logError(msg, {
      requestId,
      method: request.method,
      // No query: it's never needed to find the request, and could carry anything.
      api: new URL(request.url).pathname,
      page: event.url.pathname,
      ms: Math.round(performance.now() - started),
      ...fields,
    });
  try {
    const response = await fetch(request);
    if (response.status >= 500) fail("API call failed", { status: response.status });
    return response;
  } catch (error) {
    fail("API unreachable", { err: error });
    throw error;
  }
};

export const handleError: HandleServerError = ({ kind, error, event }) => {
  const unexpected = kind === "unknown";
  const details = makeDetails({
    where: "server",
    path: event.url.pathname,
    status: unexpected ? 500 : error.status,
    apiRequestId: event.locals.apiRequestId,
    thrown: unexpected ? error : undefined,
  });
  // Every error players can't do anything about, under the id their error page shows. A 404
  // or a refused request is theirs to fix, so it isn't logged.
  if (details.status! >= 500) {
    logError(unexpected ? "unexpected error" : "page failed", {
      ...details,
      ...(unexpected ? { err: error } : { message: error.message }),
    });
  }
  return { details };
};
