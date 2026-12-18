import { describe, expect, test, vi } from "vitest";
import { createMailer } from "./mail.ts";

const message = { to: "ana@example.com", subject: "Hi", text: "the link", html: "<p>the link</p>" };
const quietLog = () => ({ info: vi.fn(), error: vi.fn() });

describe("createMailer", () => {
  test("posts the message to Resend, with the key and the idempotency key", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}"));
    const send = createMailer({
      apiKey: "re_key",
      from: "DP <a@b.c>",
      nodeEnv: "production",
      fetchFn,
    });
    await send(message, { idempotencyKey: "k1", log: quietLog() });

    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(init?.headers).toMatchObject({
      authorization: "Bearer re_key",
      "idempotency-key": "k1",
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      from: "DP <a@b.c>",
      to: ["ana@example.com"],
      subject: "Hi",
      text: "the link",
      html: "<p>the link</p>",
    });
  });

  test("throws with Resend's reason when it refuses", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("domain is not verified", { status: 403 }));
    const send = createMailer({
      apiKey: "re_key",
      from: "DP <a@b.c>",
      nodeEnv: "production",
      fetchFn,
    });
    await expect(send(message, { log: quietLog() })).rejects.toThrow("403: domain is not verified");
  });

  test("without a key, logs the email in development, and only that it wasn't sent in production", async () => {
    const fetchFn = vi.fn<typeof fetch>();
    for (const nodeEnv of ["development", "production"] as const) {
      const log = quietLog();
      await createMailer({ apiKey: null, from: null, nodeEnv, fetchFn })(message, { log });
      const logged = JSON.stringify([log.info.mock.calls, log.error.mock.calls]);
      expect(logged.includes("the link")).toBe(nodeEnv === "development");
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
