import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { text } from "#lib/fixtures/snippets.ts";
import GroupTitle from "./GroupTitle.svelte";

test("is a third-level heading unless told otherwise", () => {
  render(GroupTitle, { children: text("Voting") });
  expect(screen.getByRole("heading", { level: 3, name: "Voting" })).toBeTruthy();
});

test("renders as the element it labels", () => {
  const { container } = render(GroupTitle, { as: "p", children: text("Time left") });
  expect(container.querySelector("p")?.textContent).toBe("Time left");
  expect(screen.queryByRole("heading")).toBeNull();
});
