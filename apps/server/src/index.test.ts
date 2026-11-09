import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const serverDir = fileURLToPath(new URL("..", import.meta.url));

/** Starts the real entry point as a child process, the way `dev` and `start` run it. */
function startServer(env: Record<string, string>) {
  const child = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
    cwd: serverDir, // so `--import tsx` resolves from this package
    env: { ...process.env, NODE_ENV: "production", HOST: "127.0.0.1", PORT: "0", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
  const exited = once(child, "exit").then(([code]) => ({ code: code as number | null, stderr }));
  return { child, exited };
}

/** Resolves with the listening address once the server logs it. */
async function listeningAddress(child: ReturnType<typeof spawn>): Promise<string> {
  for await (const line of createInterface({ input: child.stdout! })) {
    const match = /Server listening at (http:\/\/127\.0\.0\.1:\d+)/.exec(String(line));
    if (match?.[1]) return match[1];
  }
  throw new Error("server exited before listening");
}

test("starts, serves /health and exits 0 on SIGTERM", { timeout: 20_000 }, async () => {
  const { child, exited } = startServer({});
  const address = await listeningAddress(child);

  const response = await fetch(`${address}/health`);
  expect(await response.json()).toEqual({ status: "ok" });

  child.kill("SIGTERM");
  expect((await exited).code).toBe(0);
});

test("exits non-zero and names the variable on invalid config", { timeout: 20_000 }, async () => {
  const { code, stderr } = await startServer({ PORT: "abc" }).exited;
  expect(code).toBe(1);
  expect(stderr).toMatch(/PORT:/);
});
