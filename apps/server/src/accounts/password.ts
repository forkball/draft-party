import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

// The same scheme as on-deck: scrypt, with its parameters stored beside the
// hash, so the cost can be raised later without locking anyone out.

export const PASSWORD_MIN_LENGTH = 8;

interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

// N is the cost: doubling it doubles the time and memory each guess costs an
// attacker. Memory is 128 * N * r, 64 MiB here, and `derive` runs one hash at a
// time, so a burst of sign-ins can't exhaust the API's 512 MB machine.
const PRODUCTION_PARAMS: ScryptParams = { N: 65536, r: 8, p: 1 };

// Tests sign in a lot. Gated on exactly "test" (Vitest sets it), so a missing or
// misspelt NODE_ENV gets the production cost. A hash made at this cost is
// upgraded on the next sign-in anyway (see needsRehash).
const TEST_PARAMS: ScryptParams = { N: 1024, r: 8, p: 1 };

const CURRENT_PARAMS = process.env.NODE_ENV === "test" ? TEST_PARAMS : PRODUCTION_PARAMS;

const KEY_LENGTH = 64;

// scrypt throws, rather than slowing down, when it needs more than maxmem.
function maxmemFor({ N, r }: ScryptParams): number {
  return Math.max(32 * 1024 * 1024, 256 * N * r);
}

let previous: Promise<unknown> = Promise.resolve();

function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
  // `work` on both arms, so a failed hash still lets the next one run.
  const next = previous.then(work, work);
  previous = next.catch(() => {});
  return next;
}

function derive(password: string, salt: Buffer, params: ScryptParams): Promise<Buffer> {
  const options: ScryptOptions = { ...params, maxmem: maxmemFor(params) };
  return oneAtATime(
    () =>
      new Promise((resolve, reject) => {
        scrypt(password, salt, KEY_LENGTH, options, (error, key) =>
          error ? reject(error) : resolve(key),
        );
      }),
  );
}

const PREFIX = "scrypt";

function encode(params: ScryptParams, salt: Buffer, key: Buffer): string {
  return `${PREFIX}$N=${params.N},r=${params.r},p=${params.p}$${salt.toString("hex")}$${key.toString("hex")}`;
}

/** Null for anything unreadable, so a corrupt hash fails the sign-in rather than throwing. */
function decode(stored: string): { params: ScryptParams; salt: Buffer; key: Buffer } | null {
  const [prefix, settings, saltHex, keyHex, ...rest] = stored.split("$");
  if (prefix !== PREFIX || !settings || !saltHex || !keyHex || rest.length > 0) return null;

  const parsed: Partial<ScryptParams> = {};
  for (const pair of settings.split(",")) {
    const [name, value] = pair.split("=");
    if (name !== "N" && name !== "r" && name !== "p") return null;
    const numeric = Number(value);
    if (!Number.isInteger(numeric) || numeric < 1) return null;
    parsed[name] = numeric;
  }
  if (parsed.N == null || parsed.r == null || parsed.p == null) return null;

  return {
    params: { N: parsed.N, r: parsed.r, p: parsed.p },
    salt: Buffer.from(saltHex, "hex"),
    key: Buffer.from(keyHex, "hex"),
  };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return encode(CURRENT_PARAMS, salt, await derive(password, salt, CURRENT_PARAMS));
}

/** Checks a password against a hash, at whatever cost the hash was made with. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const decoded = decode(stored);
  if (!decoded) return false;
  const derived = await derive(password, decoded.salt, decoded.params);
  // timingSafeEqual throws, rather than returning false, for different lengths.
  return derived.length === decoded.key.length && timingSafeEqual(derived, decoded.key);
}

/** Whether a hash was made below the current cost, and should be redone at sign-in. */
export function needsRehash(stored: string): boolean {
  const decoded = decode(stored);
  if (!decoded) return false;
  const { N, r, p } = decoded.params;
  return N < CURRENT_PARAMS.N || r !== CURRENT_PARAMS.r || p !== CURRENT_PARAMS.p;
}

/**
 * A hash of nothing anyone knows, checked when a sign-in names no account, so
 * the answer takes as long as a wrong password and doesn't reveal which
 * usernames and emails exist.
 */
let decoyHash: Promise<string> | undefined;
export async function verifyDecoy(password: string): Promise<false> {
  decoyHash ??= hashPassword(randomBytes(16).toString("hex"));
  await verifyPassword(password, await decoyHash);
  return false;
}
