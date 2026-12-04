import type { ClientInit, HandleClientError } from "@sveltejs/kit/hooks";
import { PUBLIC_API_URL } from "$app/env/public";
import { makeDetails } from "#lib/diagnostics/details.ts";
import { createReporter, isOurs } from "#lib/diagnostics/report.ts";

const reporter = createReporter({ apiUrl: PUBLIC_API_URL });
const userAgent = () => navigator.userAgent;

export const handleError: HandleClientError = ({ kind, error, event }) => {
  const unexpected = kind === "unknown";
  const details = makeDetails({
    where: "browser",
    path: event.url.pathname,
    status: unexpected ? 500 : error.status,
    thrown: unexpected ? error : undefined,
    message: unexpected ? undefined : error.message,
    userAgent: userAgent(),
  });
  if (unexpected) console.error(`[error ${details.id}]`, error);
  // As on the server: what players can't fix is reported, under the id the error page shows.
  if (details.status! >= 500) reporter.report(details, "navigation");
  return { details };
};

// Errors outside a navigation, as in a button's handler or the draft's socket, show no error
// page, so they're only ever seen in these reports.
export const init: ClientInit = () => {
  const report = (thrown: unknown, kind: "uncaught" | "rejection") =>
    reporter.report(
      makeDetails({ where: "browser", path: location.pathname, thrown, userAgent: userAgent() }),
      kind,
    );
  window.addEventListener("error", (event) => {
    if (isOurs(location.origin, event)) report(event.error ?? event.message, "uncaught");
  });
  window.addEventListener("unhandledrejection", (event) => {
    if (isOurs(location.origin, { error: event.reason })) report(event.reason, "rejection");
  });
};
