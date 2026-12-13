import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { text } from "../../fixtures/snippets.ts";
import VoteFact from "./VoteFact.svelte";

test("shows its title over what it says", () => {
  const { container } = render(VoteFact, { title: "Time left", children: text("3 hours") });
  expect(screen.getByText("Time left").tagName).toBe("P");
  expect(container.textContent).toMatch(/Time left\s*3 hours/);
});
