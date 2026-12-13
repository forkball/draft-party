import type { ArtistSuggestionStatus, ArtistSuggestionView } from "@draft/api";
import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { apiError } from "../../fixtures/api.ts";
import SubmissionReview from "./SubmissionReview.svelte";

const base = {
  artistId: null,
  artistName: null,
  currentTier: null,
  suggestedTier: null,
  note: null,
  status: "open" as const,
  createdAt: "2026-11-19T12:00:00.000Z",
  submittedBy: null,
  currentGenres: null,
  suggestedGenres: null,
  effect: null,
};
const tier: ArtistSuggestionView = {
  ...base,
  id: "s1",
  kind: "tier",
  artistId: "big-thief",
  artistName: "Big Thief",
  currentTier: 3,
  suggestedTier: 2,
  note: "Sold out two arenas.",
  submittedBy: "ana",
};
const add: ArtistSuggestionView = {
  ...base,
  id: "s2",
  kind: "add",
  artistName: "Wednesday",
  suggestedTier: 4,
};
const remove: ArtistSuggestionView = {
  ...base,
  id: "s4",
  kind: "remove",
  artistId: "big-thief",
  artistName: "Big Thief",
  currentTier: 3,
};
const genres: ArtistSuggestionView = {
  ...base,
  id: "s5",
  kind: "genres",
  artistId: "big-thief",
  artistName: "Big Thief",
  currentTier: 3,
  currentGenres: ["folk"],
  suggestedGenres: ["indie", "folk"],
};
const other: ArtistSuggestionView = {
  ...base,
  id: "s3",
  kind: "other",
  note: "More jazz, please.",
};

function setup(byStatus: Partial<Record<ArtistSuggestionStatus, ArtistSuggestionView[]>>) {
  const load = vi.fn(async (status: ArtistSuggestionStatus) => byStatus[status] ?? []);
  const setStatus = vi.fn(async () => {});
  render(SubmissionReview, { load, setStatus });
  return { load, setStatus };
}

test("says what each open submission asks for, and who sent it", async () => {
  const { load } = setup({ open: [tier, add, remove, other, genres] });

  const list = await screen.findByRole("list", { name: "Open submissions" });
  expect(load).toHaveBeenCalledWith("open");
  const items = within(list).getAllByRole("listitem");
  expect(items[0]!.textContent).toMatch(/Move Big Thief from Mid-card to Sub-headliner/);
  expect(items[0]!.textContent).toMatch(/Sold out two arenas\./);
  expect(items[0]!.textContent).toMatch(/From ana/);
  expect(items[1]!.textContent).toMatch(/Add Wednesday \(Undercard\)/);
  expect(items[1]!.textContent).toMatch(/From a guest/);
  expect(items[2]!.textContent).toMatch(/Remove Big Thief \(Mid-card\)/);
  expect(items[2]!.textContent).toMatch(/takes them out of the catalog/);
  expect(items[3]!.textContent).toMatch(/General/);
  expect(items[3]!.textContent).toMatch(/only marks it handled/);
  expect(items[4]!.textContent).toMatch(/Change Big Thief's genres from Folk to Indie, Folk/);
  expect(items[4]!.textContent).toMatch(/sets their genres/);
});

test("accepting or declining moves a submission off the open list", async () => {
  const { setStatus } = setup({ open: [tier, add] });
  const list = await screen.findByRole("list", { name: "Open submissions" });

  await userEvent.click(within(list).getAllByRole("button", { name: "Accept" })[0]!);
  // In the tier the player suggested.
  expect(setStatus).toHaveBeenCalledWith("s1", "accepted", 2);
  await userEvent.click(within(list).getByRole("button", { name: "Decline" }));
  expect(setStatus).toHaveBeenCalledWith("s2", "declined", undefined);

  expect(await screen.findByText(/Nothing to review/)).toBeTruthy();
});

test("the other tabs list their submissions, which can be reopened", async () => {
  const { load, setStatus } = setup({ accepted: [{ ...tier, status: "accepted" }] });
  await screen.findByText(/Nothing to review/);

  await userEvent.click(screen.getByRole("button", { name: "Accepted" }));
  expect(load).toHaveBeenLastCalledWith("accepted");
  const list = await screen.findByRole("list", { name: "Accepted submissions" });
  await userEvent.click(within(list).getByRole("button", { name: "Reopen" }));
  expect(setStatus).toHaveBeenCalledWith("s1", "open", undefined);

  await userEvent.click(screen.getByRole("button", { name: "Declined" }));
  expect(await screen.findByText("No declined submissions.")).toBeTruthy();
});

test("accepted changes say whether they still stand, and where the artist is now", async () => {
  setup({
    accepted: [
      { ...tier, status: "accepted", effect: { inEffect: true, tier: 2 } },
      { ...remove, status: "accepted", effect: { inEffect: true, tier: null } },
      { ...tier, id: "s5", status: "accepted", effect: { inEffect: false, tier: 4 } },
      { ...other, status: "accepted" },
    ],
  });
  await screen.findByText(/Nothing to review/);
  await userEvent.click(screen.getByRole("button", { name: "Accepted" }));

  const list = await screen.findByRole("list", { name: "Accepted submissions" });
  const items = within(list).getAllByRole("listitem");
  expect(items[0]!.textContent).toMatch(/In effect: Sub-headliner now/);
  expect(items[1]!.textContent).toMatch(/In effect: not in the catalog/);
  expect(items[2]!.textContent).toMatch(/No longer in effect: Undercard now/);
  expect(items[3]!.textContent).not.toMatch(/effect/);
});

test("an addition without a tier is accepted by popularity", async () => {
  const { setStatus } = setup({ open: [{ ...add, suggestedTier: null }] });
  expect((await screen.findByLabelText<HTMLSelectElement>("Tier")).value).toBe("listeners");
  const accept = screen.getByRole<HTMLButtonElement>("button", { name: "Accept" });
  expect(accept.disabled).toBe(false);
  await userEvent.click(accept);
  expect(setStatus).toHaveBeenCalledWith("s2", "accepted", undefined);
});

test("an addition without a tier can go in a tier the admin picks", async () => {
  const { setStatus } = setup({ open: [{ ...add, suggestedTier: null }] });
  await userEvent.selectOptions(await screen.findByLabelText("Tier"), "2. Sub-headliner");
  await userEvent.click(screen.getByRole("button", { name: "Accept" }));
  expect(setStatus).toHaveBeenCalledWith("s2", "accepted", 2);
});

test("an addition suggested in a tier can go in by popularity instead", async () => {
  const { setStatus } = setup({ open: [add] });
  await userEvent.selectOptions(await screen.findByLabelText("Tier"), "By popularity");
  await userEvent.click(screen.getByRole("button", { name: "Accept" }));
  expect(setStatus).toHaveBeenCalledWith("s2", "accepted", undefined);
});

test("the admin can put the artist in another tier than the one suggested", async () => {
  const { setStatus } = setup({ open: [tier] });
  const picker = await screen.findByLabelText<HTMLSelectElement>("Tier");
  expect(picker.value).toBe("2");

  await userEvent.selectOptions(picker, "1. Headliner");
  await userEvent.click(screen.getByRole("button", { name: "Accept" }));

  expect(setStatus).toHaveBeenCalledWith("s1", "accepted", 1);
});

test("a removal is accepted without a tier", async () => {
  const { setStatus } = setup({ open: [remove] });
  expect(screen.queryByLabelText("Tier")).toBeNull();

  await userEvent.click(await screen.findByRole("button", { name: "Accept" }));
  expect(setStatus).toHaveBeenCalledWith("s4", "accepted", undefined);
});

test("explains a failed action, and keeps the submission", async () => {
  const load = vi.fn(async () => [tier]);
  const setStatus = vi.fn(() => Promise.reject(apiError(403, "not_admin")));
  render(SubmissionReview, { load, setStatus });

  await userEvent.click(await screen.findByRole("button", { name: "Accept" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/Only admins/);
  expect(screen.getByText(/Move Big Thief/)).toBeTruthy();
});
