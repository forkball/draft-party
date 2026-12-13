import type { ArtistSuggestionKind, CatalogArtist } from "@draft/api";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { apiError } from "../../fixtures/api.ts";
import SuggestionForm from "./SuggestionForm.svelte";

const artists: CatalogArtist[] = [
  { id: "radiohead", name: "Radiohead", tier: 1, genres: ["rock", "indie"] },
  { id: "big-thief", name: "Big Thief", tier: 3, genres: ["folk"] },
];

// jsdom has no layout, so the picker's list stays positioned out of sight, and
// counts as hidden, without accessible names.
const options = () =>
  screen.queryAllByRole("option", { hidden: true }).map((o) => o.textContent.trim());

const send = () => screen.getByRole<HTMLButtonElement>("button", { name: "Send suggestion" });

function setup(props: Partial<{ kind: ArtistSuggestionKind; artistId: string }> = {}) {
  const submit = vi.fn(async () => ({ id: "s1" }));
  const onsubmitted = vi.fn();
  render(SuggestionForm, { artists, submit, onsubmitted, ...props });
  return { submit, onsubmitted };
}

test("moves the artist the player came from to another tier, with a reason", async () => {
  const { submit, onsubmitted } = setup({ kind: "tier", artistId: "big-thief" });

  expect(screen.getByLabelText<HTMLInputElement>("Artist").value).toBe("Big Thief");
  // Their own tier isn't on offer.
  expect(screen.getByLabelText<HTMLButtonElement>(/Mid-card \(now\)/).disabled).toBe(true);
  expect(send().disabled).toBe(true);

  await userEvent.click(screen.getByLabelText("2. Sub-headliner"));
  await userEvent.type(screen.getByLabelText("Why? (optional)"), "  Sold out two arenas.  ");
  await userEvent.click(send());

  expect(submit).toHaveBeenCalledWith({
    kind: "tier",
    artistId: "big-thief",
    tier: 2,
    note: "Sold out two arenas.",
  });
  expect(onsubmitted).toHaveBeenCalled();
});

test("adds an artist, leaving out the tier and note when they're blank", async () => {
  const { submit } = setup({ kind: "add" });

  expect(send().disabled).toBe(true);
  await userEvent.type(screen.getByLabelText("Artist name"), " Phoebe Bridgers ");
  await userEvent.click(send());

  expect(submit).toHaveBeenCalledWith({ kind: "add", name: "Phoebe Bridgers" });
});

test("adds an artist with the tier they'd fit in", async () => {
  const { submit } = setup({ kind: "add" });

  await userEvent.type(screen.getByLabelText("Artist name"), "Phoebe Bridgers");
  await userEvent.click(screen.getByLabelText("2. Sub-headliner"));
  await userEvent.click(send());

  expect(submit).toHaveBeenCalledWith({ kind: "add", name: "Phoebe Bridgers", tier: 2 });
});

test("asks to remove the artist the player came from, without a tier", async () => {
  const { submit } = setup({ kind: "tier", artistId: "big-thief" });

  await userEvent.click(screen.getByLabelText("Remove an artist"));
  expect(screen.queryByLabelText("2. Sub-headliner")).toBeNull();
  await userEvent.type(screen.getByLabelText("Why? (optional)"), "A duplicate");
  await userEvent.click(send());

  expect(submit).toHaveBeenCalledWith({
    kind: "remove",
    artistId: "big-thief",
    note: "A duplicate",
  });
});

test("can't ask to remove nobody", async () => {
  setup({ kind: "remove" });
  expect(send().disabled).toBe(true);
});

test("changes an artist's genres, starting from the ones they have", async () => {
  const { submit } = setup({ kind: "genres", artistId: "radiohead" });

  const pressed = (name: string) =>
    screen.getByRole("button", { name }).getAttribute("aria-pressed");
  expect(pressed("Rock")).toBe("true");
  expect(pressed("Indie")).toBe("true");
  // The same genres are nothing to send.
  expect(send().disabled).toBe(true);

  await userEvent.click(screen.getByRole("button", { name: "Electronic" }));
  // Three is the most an artist can have.
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Jazz" }).disabled).toBe(true);
  await userEvent.click(screen.getByRole("button", { name: "Rock" }));
  await userEvent.click(send());

  expect(submit).toHaveBeenCalledWith({
    kind: "genres",
    artistId: "radiohead",
    genres: ["indie", "electronic"],
  });
});

test("finds an artist by typing part of their name", async () => {
  const { submit } = setup({ kind: "remove" });

  await userEvent.type(screen.getByLabelText("Artist"), "thief");
  expect(options()).toEqual(["Big Thief"]);
  await userEvent.keyboard("{Enter}");
  expect(screen.getByLabelText<HTMLInputElement>("Artist").value).toBe("Big Thief");
  await userEvent.click(send());

  expect(submit).toHaveBeenCalledWith({ kind: "remove", artistId: "big-thief" });
});

test("says when no artist matches the search", async () => {
  setup({ kind: "remove" });

  await userEvent.type(screen.getByLabelText("Artist"), "Phoebe");

  expect(screen.getByText(/No artist matches “Phoebe”/)).toBeTruthy();
  expect(send().disabled).toBe(true);
});

test("picking another artist starts from their genres", async () => {
  setup({ kind: "genres", artistId: "radiohead" });
  expect(screen.getByText(/Now: Rock, Indie/)).toBeTruthy();
  await userEvent.clear(screen.getByLabelText("Artist"));
  await userEvent.type(screen.getByLabelText("Artist"), "big{Enter}");
  expect(screen.getByText(/Now: Folk/)).toBeTruthy();
});

test("can't change genres to none", async () => {
  setup({ kind: "genres", artistId: "radiohead" });
  // Can't change genres to none.
  await userEvent.click(screen.getByRole("button", { name: "Rock" }));
  await userEvent.click(screen.getByRole("button", { name: "Indie" }));
  expect(send().disabled).toBe(true);
});

test("sends anything else as a note, about the artist the player came from", async () => {
  const { submit } = setup({ kind: "tier", artistId: "radiohead" });

  await userEvent.click(screen.getByLabelText("Something else"));
  expect(send().disabled).toBe(true);
  await userEvent.type(screen.getByLabelText("What should change?"), "Misspelled");
  await userEvent.click(send());

  expect(submit).toHaveBeenCalledWith({ kind: "other", artistId: "radiohead", note: "Misspelled" });
});

test("ignores an artist that isn't in the catalog", () => {
  setup({ kind: "tier", artistId: "nobody" });
  expect(screen.getByLabelText<HTMLInputElement>("Artist").value).toBe("");
});

test("shows a readable error and lets the player try again", async () => {
  const submit = vi.fn(() => Promise.reject(apiError(409, "artist_exists")));
  render(SuggestionForm, { artists, kind: "add", submit, onsubmitted: vi.fn() });

  await userEvent.type(screen.getByLabelText("Artist name"), "radiohead");
  await userEvent.click(send());

  expect((await screen.findByRole("alert")).textContent).toMatch(/already in the catalog/);
  expect(send().disabled).toBe(false);
});

test("forgets an error once the player switches to another kind of suggestion", async () => {
  const submit = vi.fn(() => Promise.reject(apiError(409, "artist_exists")));
  render(SuggestionForm, { artists, kind: "add", submit, onsubmitted: vi.fn() });

  await userEvent.type(screen.getByLabelText("Artist name"), "radiohead");
  await userEvent.click(send());
  await screen.findByRole("alert");

  await userEvent.click(screen.getByLabelText("Something else"));
  expect(screen.queryByRole("alert")).toBeNull();
});
