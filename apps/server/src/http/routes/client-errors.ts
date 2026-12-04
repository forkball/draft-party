import { ClientErrorReportSchema } from "@draft/api";
import type { FastifyInstance } from "fastify";
import type { RouteDeps } from "../route-deps.ts";
import { parse } from "../validate.ts";

/**
 * POST /api/client-errors logs errors from players' browsers, which no server sees otherwise.
 * Here rather than on the web app, because this one machine can rate-limit it. No token: a
 * report from a broken page shouldn't need one, or create one.
 */
export async function clientErrorRoutes(app: FastifyInstance, { rateLimit }: RouteDeps) {
  app.post(
    "/api/client-errors",
    {
      // Anyone can send these, so keep a broken page in a loop, or a script, from flooding the
      // logs. A page sends a few at most.
      config: { rateLimit: rateLimit.perIp(10, "1 minute") },
      bodyLimit: 8 * 1024,
    },
    async (request, reply) => {
      const report = parse(ClientErrorReportSchema, request.body);
      // A warning: browsers also throw for extensions and old versions, which aren't ours.
      request.log.warn({ report }, "browser error reported");
      return reply.code(204).send();
    },
  );
}
