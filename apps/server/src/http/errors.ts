import { ERROR_STATUS, type ErrorBody, type ErrorCode } from "@draft/api";
import type { FastifyReply } from "fastify";

export function errorBody(code: ErrorCode, message: string): ErrorBody {
  return { error: { code, message } };
}

/** Replies with the error's HTTP status and the standard error body. */
export function sendError(reply: FastifyReply, code: ErrorCode, message: string) {
  return reply.code(ERROR_STATUS[code]).send(errorBody(code, message));
}

/**
 * An error a handler throws to reply with `code` and `message`, so a check can end the request
 * from inside a helper. The app's error handler sends it.
 */
export class HttpError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

type ErrorSender<E> = (reply: FastifyReply, error: E) => FastifyReply;

/**
 * Makes a function that replies with one service's errors, in the words that service gives them.
 * A service error is its own code unless `codes` maps it to another, such as a check the request
 * schemas can't make, which is still `validation_failed`.
 */
export function errorSender<E extends ErrorCode>(messages: Record<E, string>): ErrorSender<E>;
export function errorSender<E extends string>(
  messages: Record<E, string>,
  codes: Record<E, ErrorCode>,
): ErrorSender<E>;
export function errorSender<E extends string>(
  messages: Record<E, string>,
  codes?: Record<E, ErrorCode>,
): ErrorSender<E> {
  return (reply, error) =>
    sendError(reply, codes ? codes[error] : (error as E & ErrorCode), messages[error]);
}
