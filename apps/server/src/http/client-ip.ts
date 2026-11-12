import type { FastifyRequest } from "fastify";

/**
 * The client's IP address, for rate limits. On Fly, its proxy sets
 * Fly-Client-IP and overwrites any value the client sent, so it can be trusted
 * there. Elsewhere (development, tests), Fastify's `request.ip`.
 */
export function clientIp(request: FastifyRequest, behindFly: boolean): string {
  const flyClientIp = request.headers["fly-client-ip"];
  if (behindFly && typeof flyClientIp === "string" && flyClientIp) return flyClientIp;
  return request.ip;
}
