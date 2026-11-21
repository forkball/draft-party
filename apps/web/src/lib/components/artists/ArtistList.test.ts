import type { CatalogArtist } from "@draft/api";
import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import ArtistList from "./ArtistList.svelte";

const artists: CatalogArtist[] = [
  { id: "radiohead", name: "Radiohead", tier: 1, genres: [] },
  { id: "bjork", name: "Björk", tier: 1, genres: [] },
  { id: "big-thief", name: "Big Thief", tier: 3, genres: [] },
];

test("lists the artists by tier, each linking to a suggestion about them", () => {
  render(ArtistList, { artists });

  const headliners = screen.getByRole("list", { name: "Headliner" });
  expect(
    within(headliners)
      .getAllByRole("listitem")
      .map((li) => li.textContent),
  ).toEqual([expect.stringContaining("Radiohead"), expect.stringContaining("Björk")]);
  expect(screen.queryByRole("list", { name: "Sub-headliner" })).toBeNull();
  expect(
    screen.getByRole("link", { name: "Suggest a change to Big Thief" }).getAttribute("href"),
  ).toBe("/festival/artists/suggest/big-thief");
});

test("filters by name, ignoring case and accents", async () => {
  render(ArtistList, { artists });

  await userEvent.type(screen.getByLabelText("Find an artist"), "BJORK");

  expect(screen.getByText("Björk")).toBeTruthy();
  expect(screen.queryByText("Radiohead")).toBeNull();
  expect(screen.queryByRole("list", { name: "Mid-card" })).toBeNull();
});

test("offers to suggest an artist nobody matches", async () => {
  render(ArtistList, { artists });

  await userEvent.type(screen.getByLabelText("Find an artist"), "Phoebe");

  expect(screen.getByText(/No artist matches “Phoebe”/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Suggest adding them" }).getAttribute("href")).toBe(
    "/festival/artists/suggest",
  );
});
