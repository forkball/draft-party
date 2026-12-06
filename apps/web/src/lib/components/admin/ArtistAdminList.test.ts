import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import type { AdminArtist } from "@draft/api";
import { adminArtist, apiError } from "../fixtures.ts";
import ArtistAdminList from "./ArtistAdminList.svelte";

const artists = [
  adminArtist("radiohead", { deezerId: 399 }),
  adminArtist("bjork", {
    name: "Björk",
    tier: 3,
    decisions: {
      name: null,
      genres: null,
      decades: null,
      tier: 3,
      deezerId: null,
      added: false,
      removed: false,
    },
  }),
  adminArtist("twice", {
    tier: null,
    imported: false,
  }),
];

function setup(
  add = vi.fn(async () => adminArtist("big-thief", { tier: 2 })),
  list: AdminArtist[] = artists,
) {
  const load = vi.fn(async () => ({ artists: list, genres: ["rock", "jazz"] }));
  const confirmDeezer = vi.fn(async (artist: AdminArtist) => artist);
  render(ArtistAdminList, { load, add, confirmDeezer });
  return { load, add, confirmDeezer };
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

  await userEvent.type(screen.getByLabelText("Name or Last.fm link"), " Big Thief ");
  await userEvent.selectOptions(screen.getByLabelText("Tier"), "2. Sub-headliner");
  await userEvent.click(screen.getByRole("button", { name: "Add" }));

  expect(add).toHaveBeenCalledWith({ name: "Big Thief", tier: 2 });
  expect((await screen.findByRole("link", { name: "Big Thief" })).getAttribute("href")).toBe(
    "/admin/artists/big-thief",
  );
  expect(load).toHaveBeenCalledTimes(2);
});

test("adds an artist by their listeners, without a tier, and says where they landed", async () => {
  const { add } = setup(vi.fn(async () => adminArtist("cameron-winter", { tier: 5 })));
  await screen.findByRole("list", { name: "Artists" });
  expect(screen.getByLabelText<HTMLSelectElement>("Tier").value).toBe("");

  await userEvent.type(screen.getByLabelText("Name or Last.fm link"), "Cameron Winter");
  await userEvent.click(screen.getByRole("button", { name: "Add" }));

  expect(add).toHaveBeenCalledWith({ name: "Cameron Winter" });
  expect(await screen.findByText(/, as Opener\./)).toBeTruthy();
});

test("adds the artist a pasted Last.fm link is for, spelled as Last.fm spells them", async () => {
  const { add } = setup(vi.fn(async () => adminArtist("lucy", { name: "Lücy", tier: 5 })));
  await screen.findByRole("list", { name: "Artists" });

  await userEvent.type(
    screen.getByLabelText("Name or Last.fm link"),
    "https://www.last.fm/music/L%C3%BCcy",
  );
  expect(screen.getByText(/as Last\.fm spells them/).textContent).toMatch(/Adds Lücy/);
  await userEvent.click(screen.getByRole("button", { name: "Add" }));

  expect(add).toHaveBeenCalledWith({ name: "Lücy" });
});

test("says to pick a tier when Last.fm doesn't know the artist", async () => {
  setup(vi.fn(() => Promise.reject(apiError(409, "tier_required"))));
  await screen.findByRole("list", { name: "Artists" });

  await userEvent.type(screen.getByLabelText("Name or Last.fm link"), "Nobody Knows");
  await userEvent.click(screen.getByRole("button", { name: "Add" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/Last\.fm doesn't know/);
});

test("explains an addition that was turned away", async () => {
  setup(vi.fn(() => Promise.reject(apiError(409, "artist_exists"))));
  await screen.findByRole("list", { name: "Artists" });

  await userEvent.type(screen.getByLabelText("Name or Last.fm link"), "Radiohead");
  await userEvent.selectOptions(screen.getByLabelText("Tier"), "1. Headliner");
  await userEvent.click(screen.getByRole("button", { name: "Add" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/already in the catalog/);
});

test("lists the catalog's Deezer pages to check, and confirms one", async () => {
  const whitney = adminArtist("whitney", { deezerId: 990112, deezerCheck: "shared-name" });
  const { load, confirmDeezer } = setup(undefined, [
    whitney,
    adminArtist("over-the-garden-wall", { deezerId: 1255726, deezerCheck: "no-sample" }),
    adminArtist("lucy", { deezerCheck: "not-found" }),
    adminArtist("gone", { tier: null, deezerCheck: "not-found" }),
    adminArtist("radiohead", { deezerId: 399 }),
  ]);
  const list = await screen.findByRole("list", { name: "Deezer pages to check" });
  const items = within(list).getAllByRole("listitem");
  expect(items.map((item) => within(item).getAllByRole("link")[0]!.textContent)).toEqual([
    "Whitney",
    "Over The Garden Wall",
    "Lucy",
  ]);
  expect(items[0]!.textContent).toMatch(/Other artists on Deezer have this name/);
  expect(
    within(items[0]!)
      .getByRole("link", { name: /Their page/ })
      .getAttribute("href"),
  ).toBe("https://www.deezer.com/artist/990112");
  // Without a page there's nothing to confirm: the fix is on the artist's page.
  expect(within(items[2]!).queryByRole("button")).toBeNull();

  await userEvent.click(within(items[0]!).getByRole("button", { name: "It's Whitney" }));
  expect(confirmDeezer).toHaveBeenCalledWith(whitney);
  expect(load).toHaveBeenCalledTimes(2);
});

test("says when there's nothing to check", async () => {
  setup(undefined, [adminArtist("radiohead", { deezerId: 399 })]);
  expect(await screen.findByText("Nothing to check.")).toBeTruthy();
});
