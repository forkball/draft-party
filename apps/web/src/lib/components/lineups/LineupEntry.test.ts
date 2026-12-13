import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { text } from "#lib/fixtures/snippets.ts";
import LineupEntry from "./LineupEntry.svelte";

test("shows the artist with their tier and what they cost", () => {
  const { container } = render(LineupEntry, { tier: 1, price: 12, children: text("Ana Kosmos") });
  expect(screen.getByText("Ana Kosmos")).toBeTruthy();
  expect(screen.getByText("Headliner")).toBeTruthy();
  expect(screen.getByText("$12")).toBeTruthy();
  // The tier sits under the name.
  expect(container.textContent?.indexOf("Ana Kosmos")).toBeLessThan(
    container.textContent?.indexOf("Headliner") ?? -1,
  );
});

test("puts the tier first when compact", () => {
  const { container } = render(LineupEntry, {
    tier: 2,
    price: 5,
    compact: true,
    children: text("Ben Arcade"),
  });
  expect(container.textContent?.indexOf("Sub-headliner")).toBeLessThan(
    container.textContent?.indexOf("Ben Arcade") ?? -1,
  );
});
