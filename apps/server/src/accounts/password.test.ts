import { expect, test } from "vitest";
import { hashPassword, needsRehash, verifyDecoy, verifyPassword } from "./password.ts";

test("hashes with a salt and its parameters, and verifies only the right password", async () => {
  const hash = await hashPassword("correct horse");
  expect(hash).toMatch(/^scrypt\$N=1024,r=8,p=1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  expect(await hashPassword("correct horse")).not.toBe(hash);

  expect(await verifyPassword("correct horse", hash)).toBe(true);
  expect(await verifyPassword("correct horsE", hash)).toBe(false);
});

test("verifies at the cost a hash was made with, and asks to redo cheaper ones", async () => {
  const hash = await hashPassword("pw-123456");
  const cheaper = hash.replace("N=1024", "N=512");
  expect(needsRehash(hash)).toBe(false);
  expect(needsRehash(cheaper)).toBe(true);
  // A different cost derives different bytes.
  expect(await verifyPassword("pw-123456", cheaper)).toBe(false);
});

test.each(["", "plain", "scrypt$N=1024$aa$bb", "scrypt$N=x,r=8,p=1$aa$bb", "bcrypt$a$b$c"])(
  "rejects the unreadable hash %j",
  async (stored) => {
    expect(await verifyPassword("anything", stored)).toBe(false);
    expect(needsRehash(stored)).toBe(false);
  },
);

test("the decoy never matches", async () => {
  expect(await verifyDecoy("anything")).toBe(false);
});
