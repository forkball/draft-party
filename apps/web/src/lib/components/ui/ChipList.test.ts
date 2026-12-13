import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import ChipList from "./ChipList.svelte";

const items = () => screen.getAllByRole("listitem").map((item) => item.textContent?.trim());

test("shows each label as a chip", () => {
  render(ChipList, { labels: ["Pop", "Rock"], "aria-label": "Genres" });
  expect(screen.getByRole("list", { name: "Genres" })).toBeTruthy();
  expect(items()).toEqual(["Pop", "Rock"]);
});

test("shows the empty label when there are none", () => {
  render(ChipList, { labels: [], empty: "Any genre" });
  expect(items()).toEqual(["Any genre"]);
});

test("counts the labels left out", () => {
  render(ChipList, { labels: ["1990s"], more: 2, shrink: true });
  expect(items()).toEqual(["1990s", "+2"]);
});
