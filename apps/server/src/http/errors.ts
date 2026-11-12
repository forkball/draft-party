import { ERROR_STATUS, type ErrorBody, type ErrorCode } from "@draft/api";
import type { FastifyReply } from "fastify";

export function errorBody(code: ErrorCode, message: string): ErrorBody {
  return { error: { code, message } };
}

/** Replies with the error's HTTP status and the standard error body. */
export function sendError(reply: FastifyReply, code: ErrorCode, message: string) {
  return reply.code(ERROR_STATUS[code]).send(errorBody(code, message));
}
