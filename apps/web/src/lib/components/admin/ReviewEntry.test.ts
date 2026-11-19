import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import ReviewEntry from "./ReviewEntry.svelte";

test("links an admin to the review page", () => {
  render(ReviewEntry, { isAdmin: true });
  expect(screen.getByRole("link", { name: /Review submissions/ }).getAttribute("href")).toBe(
    "/admin/submissions",
  );
});

test("shows nothing to anyone else", () => {
  render(ReviewEntry, { isAdmin: false });
  expect(screen.queryByRole("link")).toBeNull();
});
