import type { z } from "zod";
import { HttpError } from "./errors.ts";

/**
 * Validates a request part against a contract schema. If it doesn't match, the request ends with
 * `validation_failed`, and a message that names every bad field.
 */
export function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const message = result.error.issues
    .map((issue) => `${issue.path.length ? issue.path.join(".") : "body"}: ${issue.message}`)
    .join("; ");
  throw new HttpError("validation_failed", message);
}
