import { expect, test } from "vitest";
import { apiUrlSchema } from "./config.ts";

test("accepts an http(s) URL and drops a trailing slash", () => {
  expect(apiUrlSchema.parse("https://api.example.com/")).toBe("https://api.example.com");
  expect(apiUrlSchema.parse("http://localhost:8080")).toBe("http://localhost:8080");
});

test("drops a trailing dot from the hostname", () => {
  expect(apiUrlSchema.parse("https://api.example.com.")).toBe("https://api.example.com");
  expect(apiUrlSchema.parse("https://api.example.com./v1/")).toBe("https://api.example.com/v1");
});

test.each([undefined, "", "localhost:8080", "ftp://example.com"])("rejects %j", (value) => {
  const result = apiUrlSchema.safeParse(value);
  expect(result.success).toBe(false);
  expect(result.error?.issues[0]?.message).toBe(
    "must be an http(s) URL, like https://api.example.com",
  );
});
