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
    listeners: 1500000,
    decades: [2010, 2020],
  }),
  save = vi.fn(async (body: object) => ({ ...artist, ...body }) as AdminArtist),
) {
  const load = vi.fn(async () => ({ artists: [artist], genres: GENRES }));
  const loadHistory = vi.fn(async () => [edit]);
  render(ArtistEditor, { artistId: "big-thief", load, loadHistory, save });
  return { save, loadHistory };
}

const now = async () => within(await screen.findByTestId("artist-now"));

test("shows the artist as drafts use them now, and their history", async () => {
  setup(
    adminArtist("big-thief", {
      name: "Big Thief",
      tier: 2,
      genres: ["indie", "rock"],
      listeners: 1500000,
      decades: [2010, 2020],
      deezerId: 77,
      // What the import said differs, and isn't shown.
      lastfm: { name: "Big Thief Band", listeners: 1500000, genres: ["folk"], deezerId: 12 },
    }),
  );
  expect(await screen.findByRole("heading", { name: "Big Thief" })).toBeTruthy();
  expect(screen.getByText("Sub-headliner in the catalog.")).toBeTruthy();
  const shown = await now();
  expect(shown.getByText("Indie, Rock")).toBeTruthy();
  expect(shown.getByText("2010s, 2020s")).toBeTruthy();
  expect(shown.getByRole<HTMLAnchorElement>("link", { name: /^77/ }).href).toBe(
    "https://www.deezer.com/artist/77",
  );
  expect(shown.getByText((1500000).toLocaleString())).toBeTruthy();
  expect(shown.getByText("Nothing")).toBeTruthy();
  expect(screen.queryByText(/Big Thief Band|Folk|import/i)).toBeNull();

  // The form starts from the same values.
  expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Big Thief");
  expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "Indie" }).checked).toBe(true);
  expect(screen.getByLabelText<HTMLInputElement>("Deezer").value).toBe("77");

  const changes = await screen.findByRole("list", { name: "Changes" });
  expect(changes.textContent).toMatch(/Tier: set by popularity → 1\. Headliner/);
  expect(changes.textContent).toMatch(/Removed by an admin: no → yes/);
  expect(changes.textContent).toMatch(/by ana · edited directly/);
});

test("says what admins changed about the artist", async () => {
  setup(
    adminArtist("big-thief", {
      tier: 2,
      deezerId: 12,
      imported: false,
      lastfm: { name: "Big Thief", listeners: 1500000, genres: [], deezerId: 12 },
      decisions: {
        name: null,
        genres: ["indie"],
        decades: null,
        tier: 2,
        deezerId: 12,
        added: false,
        removed: false,
      },
    }),
  );
  expect(
    (await now()).getByText("Pinned, Own genres, Deezer checked, Not in the import"),
  ).toBeTruthy();
});

test("says what an artist without decades or a Deezer page has", async () => {
  setup(adminArtist("big-thief", { genres: [], decades: [], deezerId: null }));
  const shown = await now();
  expect(shown.getByText("None")).toBeTruthy();
  expect(shown.getByText("Not known yet")).toBeTruthy();
  expect(shown.getByText(/no sample/)).toBeTruthy();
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

test("changes the genres from the ones they have, at most three, most fitting first", async () => {
  const { save } = setup();
  await userEvent.click(await screen.findByRole("checkbox", { name: "Rock" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "Jazz" }));
  expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "Pop" }).disabled).toBe(true);

  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenCalledWith({ genres: ["indie", "rock", "jazz"] });
});

test("renames the artist and takes them out of the catalog", async () => {
  const { save } = setup();
  const field = await screen.findByLabelText("Name");
  await userEvent.clear(field);
  await userEvent.type(field, "Big Thief (band)");
  await userEvent.click(screen.getByRole("checkbox", { name: "In the catalog" }));
  await userEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(save).toHaveBeenCalledWith({ name: "Big Thief (band)", listed: false });
});

test("won't save an empty name", async () => {
  const { save } = setup();
  await userEvent.clear(await screen.findByLabelText("Name"));
  expect(screen.getByText("An artist needs a name.")).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(true);
  expect(save).not.toHaveBeenCalled();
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

test("sets another Deezer page from its link", async () => {
  const { save } = setup(adminArtist("big-thief", { deezerId: 77 }));
  const field = await screen.findByLabelText("Deezer");
  await userEvent.clear(field);
  await userEvent.type(field, "https://www.deezer.com/en/artist/1182");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenCalledWith({ deezerId: 1182 });
});

test("won't save what isn't a Deezer artist, or no page for one that has one", async () => {
  const { save } = setup(adminArtist("big-thief", { deezerId: 77 }));
  const field = await screen.findByLabelText("Deezer");
  await userEvent.clear(field);
  expect(screen.getByText(/Paste the link to their page on Deezer/)).toBeTruthy();

  await userEvent.type(field, "https://www.deezer.com/track/3135556");
  expect(field.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByText(/isn't an artist's page on Deezer/)).toBeTruthy();
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Save" });
  expect(button.disabled).toBe(true);
  expect(save).not.toHaveBeenCalled();
});

test("still shows an artist from an API without decades or listeners", async () => {
  const { listeners: _, decades: __, ...older } = adminArtist("big-thief", { genres: ["indie"] });
  setup(older as AdminArtist);
  const shown = await now();
  expect(shown.getByText("Not known yet")).toBeTruthy();
  expect(shown.getByText("unknown")).toBeTruthy();
});

test("puts an artist in other decades than their top tracks, and back", async () => {
  const elvis = adminArtist("big-thief", {
    decades: [1960, 1970, 1990],
    trackDecades: [1960, 1970, 1990],
  });
  const save = vi.fn(async (body: { decades?: number[] | null }) =>
    adminArtist("big-thief", {
      decades: (body.decades ?? elvis.trackDecades) as AdminArtist["decades"],
      trackDecades: elvis.trackDecades,
      decisions: { ...elvis.decisions, decades: body.decades ?? null },
    }),
  );
  setup(elvis, save);
  expect(await screen.findByText(/From their top tracks/)).toBeTruthy();
  expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "1990s" }).checked).toBe(true);

  await userEvent.click(screen.getByRole("checkbox", { name: "1990s" }));
  expect(screen.getByText(/Their top tracks say 1960s, 1970s, 1990s/)).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenLastCalledWith({ decades: [1960, 1970] });
  expect((await now()).getByText("1960s, 1970s")).toBeTruthy();

  await userEvent.click(screen.getByRole("button", { name: "Follow their top tracks" }));
  expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "1990s" }).checked).toBe(true);
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenLastCalledWith({ decades: null });
});

test("won't save an artist in no decade", async () => {
  const { save } = setup();
  await userEvent.click(await screen.findByRole("checkbox", { name: "2010s" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "2020s" }));
  expect(screen.getByText(/Pick at least one/)).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(true);
  expect(save).not.toHaveBeenCalled();
});
