import type { AdminArtist, ArtistEditView } from "@draft/api";
import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { adminArtist, apiError } from "../fixtures.ts";
import ArtistEditor from "./ArtistEditor.svelte";

const GENRES = ["pop", "rock", "indie", "jazz"];

const edit: ArtistEditView = {
  id: 1,
  createdAt: "2026-11-21T12:00:00.000Z",
  by: "ana",
  suggestionId: null,
  isUndo: false,
  undone: false,
  changes: [
    { field: "tier", before: null, after: 1 },
    { field: "removed", before: false, after: true },
  ],
};

function setup(
  artist: AdminArtist = adminArtist("big-thief", {
    tier: 2,
    genres: ["indie"],
    lastfm: { name: "Big Thief", listeners: 1500000, genres: ["indie"], deezerId: null },
  }),
  save = vi.fn(async (body: object) => ({ ...artist, ...body }) as AdminArtist),
) {
  const load = vi.fn(async () => ({ artists: [artist], genres: GENRES }));
  const loadHistory = vi.fn(async () => [edit]);
  render(ArtistEditor, { artistId: "big-thief", load, loadHistory, save });
  return { save, loadHistory };
}

test("shows what the import says, and the artist's history", async () => {
  setup();
  expect(await screen.findByRole("heading", { name: "Big Thief" })).toBeTruthy();
  expect(screen.getByText("Sub-headliner in the catalog.")).toBeTruthy();
  expect(screen.getByText((1500000).toLocaleString())).toBeTruthy();

  const changes = await screen.findByRole("list", { name: "Changes" });
  expect(changes.textContent).toMatch(/Tier: set by listeners → 1\. Headliner/);
  expect(changes.textContent).toMatch(/Removed by an admin: no → yes/);
  expect(changes.textContent).toMatch(/by ana · edited directly/);
});

test("saves only what changed, then reloads the history", async () => {
  const { save, loadHistory } = setup();
  const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Save" });
  expect(button.disabled).toBe(true);

  await userEvent.selectOptions(screen.getByLabelText("Tier"), "1. Headliner");
  await userEvent.click(button);

  expect(save).toHaveBeenCalledWith({ tier: 1 });
  expect(await screen.findByText("Saved.")).toBeTruthy();
  expect(loadHistory).toHaveBeenCalledTimes(2);
});

test("sets the admin's own genres, at most three", async () => {
  const { save } = setup();
  const rock = await screen.findByRole<HTMLInputElement>("checkbox", { name: "rock" });
  expect(rock.disabled).toBe(true);

  await userEvent.click(screen.getByRole("checkbox", { name: "The import's" }));
  await userEvent.click(rock);
  await userEvent.click(screen.getByRole("checkbox", { name: "jazz" }));
  expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "pop" }).disabled).toBe(true);

  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenCalledWith({ genres: ["indie", "rock", "jazz"] });
});

test("renames the artist and takes them out of the catalog", async () => {
  const { save } = setup();
  await userEvent.type(await screen.findByLabelText("Name"), "Big Thief (band)");
  await userEvent.click(screen.getByRole("checkbox", { name: "In the catalog" }));
  await userEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(save).toHaveBeenCalledWith({ name: "Big Thief (band)", listed: false });
});

test("explains a save that was turned away", async () => {
  setup(
    undefined,
    vi.fn(() => Promise.reject(apiError(409, "catalog_too_small"))),
  );
  await userEvent.click(await screen.findByRole("checkbox", { name: "In the catalog" }));
  await userEvent.click(screen.getByRole("button", { name: "Save" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/too few artists/);
});

test("says so when there's no such artist", async () => {
  const load = vi.fn(async () => ({ artists: [], genres: GENRES }));
  render(ArtistEditor, { artistId: "nobody", load, loadHistory: vi.fn(), save: vi.fn() });
  expect(await screen.findByText("There's no artist with that id.")).toBeTruthy();
});

test("an artist only admins added says no import has had them", async () => {
  setup(
    adminArtist("big-thief", {
      name: "Big Thief",
      lastfm: null,
      imported: false,
      decisions: {
        name: "Big Thief",
        genres: null,
        tier: 2,
        deezerId: null,
        added: true,
        removed: false,
      },
    }),
  );
  const card = (await screen.findByRole("heading", { name: "From the import" })).closest(
    "[data-slot=card]",
  );
  expect(within(card as HTMLElement).getByText(/an admin added them/)).toBeTruthy();
});

test("sets a Deezer page from its link, and puts back the import's", async () => {
  const { save } = setup(
    adminArtist("big-thief", {
      deezerId: 77,
      lastfm: { name: "Big Thief", listeners: 1500000, genres: [], deezerId: 77 },
    }),
  );
  const link = await screen.findByRole<HTMLAnchorElement>("link", {
    name: /their page on Deezer/,
  });
  expect(link.href).toBe("https://www.deezer.com/artist/77");

  const field = screen.getByLabelText("Deezer");
  await userEvent.type(field, "https://www.deezer.com/en/artist/1182");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenCalledWith({ deezerId: 1182 });
});

test("won't save what isn't a Deezer artist", async () => {
  const { save } = setup();
  const field = await screen.findByLabelText("Deezer");
  await userEvent.type(field, "https://www.deezer.com/track/3135556");
  expect(field.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByText(/isn't an artist's page on Deezer/)).toBeTruthy();
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Save" });
  expect(button.disabled).toBe(true);
  expect(save).not.toHaveBeenCalled();
});

test("says when there's no sample", async () => {
  setup();
  expect(await screen.findByText(/No Deezer page, so players get no sample/)).toBeTruthy();
});
