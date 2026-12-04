import type { ClientInit, HandleClientError } from "@sveltejs/kit/hooks";
import { version } from "$app/env";
import { PUBLIC_API_URL } from "$app/env/public";
import { describeThrown, errorId, type ErrorDetails } from "#lib/diagnostics/details.ts";
import { createReporter, isOurs } from "#lib/diagnostics/report.ts";

const reporter = createReporter({ apiUrl: PUBLIC_API_URL });

function detailsFor(thrown: unknown, status: number): ErrorDetails {
  return {
    id: errorId(),
    where: "browser",
    time: new Date().toISOString(),
    path: location.pathname,
    version,
    status,
    ...describeThrown(thrown),
    userAgent: navigator.userAgent,
  };
}

export const handleError: HandleClientError = ({ kind, error, event }) => {
  if (kind !== "unknown") {
    const details: ErrorDetails = {
      id: errorId(),
      where: "browser",
      time: new Date().toISOString(),
      path: event.url.pathname,
      version,
      status: error.status,
      message: error.message,
      userAgent: navigator.userAgent,
    };
    // As on the server: what players can't fix is reported, a 404 isn't.
    if (details.status >= 500) reporter.report(details, "navigation");
    return { details };
  }
  const details = { ...detailsFor(error, 500), path: event.url.pathname };
  console.error(`[error ${details.id}]`, error);
  // Under the id the error page shows, so what a player sends finds it in the API's logs.
  reporter.report(details, "navigation");
  return { details };
};

// Errors outside a navigation, as in a button's handler or the draft's socket, show no error
// page, so they're only ever seen in these reports.
export const init: ClientInit = () => {
  window.addEventListener("error", (event) => {
    if (isOurs(location.origin, event))
      reporter.report(detailsFor(event.error ?? event.message, 500), "uncaught");
  });
  window.addEventListener("unhandledrejection", (event) => {
    if (isOurs(location.origin, { error: event.reason })) {
      reporter.report(detailsFor(event.reason, 500), "rejection");
    }
  });
};
