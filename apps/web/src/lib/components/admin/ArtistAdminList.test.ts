import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { adminArtist, apiError } from "../fixtures.ts";
import ArtistAdminList from "./ArtistAdminList.svelte";

const artists = [
  adminArtist("radiohead", { deezerId: 399 }),
  adminArtist("bjork", {
    name: "Björk",
    tier: 3,
    decisions: { name: null, genres: null, tier: 3, deezerId: null, added: false, removed: false },
  }),
  adminArtist("twice", {
    tier: null,
    imported: false,
  }),
];

function setup(add = vi.fn(async () => adminArtist("big-thief", { tier: 2 }))) {
  const load = vi.fn(async () => ({ artists, genres: ["rock", "jazz"] }));
  render(ArtistAdminList, { load, add });
  return { load, add };
}

test("lists the catalog's artists, with their tier and what admins changed", async () => {
  setup();
  const list = await screen.findByRole("list", { name: "Artists" });
  const items = within(list).getAllByRole("listitem");
  expect(items).toHaveLength(2);
  expect(items[0]!.textContent).toMatch(/Radiohead.*Headliner/);
  expect(items[0]!.textContent).not.toMatch(/Deezer/);
  expect(items[1]!.textContent).toMatch(/Björk.*Pinned.*No Deezer page.*Mid-card/);
  expect(within(items[0]!).getByRole("link", { name: "Radiohead" }).getAttribute("href")).toBe(
    "/admin/artists/radiohead",
  );
});

test("shows artists out of the catalog when asked, and finds them by name", async () => {
  setup();
  await screen.findByRole("list", { name: "Artists" });

  await userEvent.click(screen.getByLabelText(/Show artists out of the catalog \(1\)/));
  expect(screen.getByText("Twice").closest("li")!.textContent).toMatch(
    /Not in the import.*Out of the catalog/,
  );

  await userEvent.type(screen.getByLabelText("Find an artist"), "bjork");
  const items = within(screen.getByRole("list", { name: "Artists" })).getAllByRole("listitem");
  expect(items.map((item) => item.textContent)).toEqual([expect.stringMatching(/Björk/)]);
});

test("adds an artist in a tier, and links to them", async () => {
  const { add, load } = setup();
  await screen.findByRole("list", { name: "Artists" });

  await userEvent.type(screen.getByLabelText("Name"), " Big Thief ");
  await userEvent.selectOptions(screen.getByLabelText("Tier"), "2. Sub-headliner");
  await userEvent.click(screen.getByRole("button", { name: "Add" }));

  expect(add).toHaveBeenCalledWith({ name: "Big Thief", tier: 2 });
  expect((await screen.findByRole("link", { name: "Big Thief" })).getAttribute("href")).toBe(
    "/admin/artists/big-thief",
  );
  expect(load).toHaveBeenCalledTimes(2);
});

test("explains an addition that was turned away", async () => {
  setup(vi.fn(() => Promise.reject(apiError(409, "artist_exists"))));
  await screen.findByRole("list", { name: "Artists" });

  await userEvent.type(screen.getByLabelText("Name"), "Radiohead");
  await userEvent.selectOptions(screen.getByLabelText("Tier"), "1. Headliner");
  await userEvent.click(screen.getByRole("button", { name: "Add" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/already in the catalog/);
});
