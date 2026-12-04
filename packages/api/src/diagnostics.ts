import { z } from "zod";

/**
 * The ids that tie log lines together: the web server's API calls, error pages and browser
 * reports. Short and plain, so they can't put anything odd in a log.
 */
export const REQUEST_ID_PATTERN = /^[\w-]{8,64}$/;

/** Plain text, on one line, so a report can't fake a log line. */
const line = (max: number) =>
  z
    .string()
    .max(max)
    .regex(/^[^\p{Cc}]*$/u, "must be one line");

/**
 * `POST /api/client-errors`: an error in a player's browser, which no server would otherwise
 * see. The web app redacts it before sending (query strings, tokens, emails).
 */
export const ClientErrorReportSchema = z.strictObject({
  /** The id the error page's "For nerds" section shows, to find this report. */
  id: z.string().regex(REQUEST_ID_PATTERN),
  /** Navigating (a page's load or render), an uncaught error, or an unhandled rejection. */
  kind: z.enum(["navigation", "uncaught", "rejection"]),
  time: line(40),
  path: line(300),
  /** The web app's build. */
  version: line(64),
  status: z.int().min(100).max(599).optional(),
  name: line(100).optional(),
  message: line(500).optional(),
  /** Lines of a stack, so line breaks are allowed. */
  stack: z
    .string()
    .max(3000)
    .regex(/^[^\p{Cc}]*(?:\n[^\p{Cc}]*)*$/u, "can't contain control characters")
    .optional(),
  userAgent: line(400).optional(),
});

export type ClientErrorReport = z.infer<typeof ClientErrorReportSchema>;
