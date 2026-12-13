import type { Result } from "../shared/result.ts";

/** The value of a result the test expects to succeed; throws with the error if it failed. */
export function value<T, E extends string>(result: Result<T, E>): T {
  if (!result.ok) throw new Error(`expected ok, got ${result.error}`);
  return result.value;
}
