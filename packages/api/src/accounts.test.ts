import { describe, expect, test } from "vitest";
import { UsernameSchema, USERNAME_PATTERN } from "./accounts.ts";

describe("UsernameSchema", () => {
  test.each(["ana", "a.b-c_1", "x".repeat(16)])("accepts %j", (name) => {
    expect(UsernameSchema.safeParse(name).success).toBe(true);
  });

  test.each(["ab", "x".repeat(17), "ana@home", "a b c"])("rejects %j", (name) => {
    expect(UsernameSchema.safeParse(name).success).toBe(false);
  });

  test("checks the same as the sign-up form's pattern, which browsers read with the v flag", () => {
    const form = new RegExp(`^(?:${USERNAME_PATTERN})$`, "v");
    for (const name of ["a.b-c_1", "ab", "ana@home"]) {
      expect(form.test(name)).toBe(UsernameSchema.safeParse(name).success);
    }
  });
});
