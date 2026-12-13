import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { text } from "#lib/fixtures/snippets.ts";
import Tile from "./Tile.svelte";

test("is a link when it has somewhere to go", () => {
  render(Tile, { href: "/r/ABCD", children: text("Room ABCD") });
  expect(screen.getByRole("link", { name: "Room ABCD" }).getAttribute("href")).toBe("/r/ABCD");
});

test("is a plain box otherwise", () => {
  render(Tile, { children: text("Ana") });
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.getByText("Ana")).toBeTruthy();
});
