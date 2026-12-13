import { expect, test } from "vitest";
import { toggled } from "./toggle.ts";

test("adds a missing value at the end, and removes one that's there", () => {
  expect(toggled(["b", "a"], "c")).toEqual(["b", "a", "c"]);
  expect(toggled(["b", "a"], "b")).toEqual(["a"]);
});

test("keeps every value in its place in the order given", () => {
  const order = ["a", "b", "c"];
  expect(toggled(["c"], "a", order)).toEqual(["a", "c"]);
  expect(toggled(["a", "c"], "a", order)).toEqual(["c"]);
});
