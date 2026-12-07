import type { FastifyRequest } from "fastify";
import { describe, expect, test } from "vitest";
import { clientIp } from "./client-ip.ts";

function request(headers: Record<string, string>): FastifyRequest {
  return { headers, ip: "10.0.0.1" } as unknown as FastifyRequest;
}

describe("clientIp", () => {
  test("behind Fly's proxy, uses Fly-Client-IP", () => {
    expect(clientIp(request({ "fly-client-ip": "203.0.113.7" }), true)).toBe("203.0.113.7");
  });

  test("behind Fly's proxy, falls back to request.ip without the header", () => {
    expect(clientIp(request({}), true)).toBe("10.0.0.1");
  });

  test("anywhere else, ignores Fly-Client-IP, which the client can set", () => {
    expect(clientIp(request({ "fly-client-ip": "203.0.113.7" }), false)).toBe("10.0.0.1");
  });
});
