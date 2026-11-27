/**
 * What a service method returns: its value, or the rule it would break. Broken
 * rules are expected, so they're values the caller has to handle; unexpected
 * failures (the database is down) still throw.
 */
export type Result<T, E extends string> = { ok: true; value: T } | { ok: false; error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const fail = <E extends string>(error: E): Result<never, E> => ({ ok: false, error });
