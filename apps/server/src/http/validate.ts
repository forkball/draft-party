import type { z } from "zod";

export type Parsed<T> = { ok: true; data: T } | { ok: false; message: string };

/** Validates a request part against a contract schema. The message names every bad field. */
export function parse<S extends z.ZodType>(schema: S, value: unknown): Parsed<z.output<S>> {
  const result = schema.safeParse(value);
  if (result.success) return { ok: true, data: result.data };
  const message = result.error.issues
    .map((issue) => `${issue.path.length ? issue.path.join(".") : "body"}: ${issue.message}`)
    .join("; ");
  return { ok: false, message };
}
