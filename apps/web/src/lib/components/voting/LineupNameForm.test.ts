import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { apiError } from "#lib/fixtures/api.ts";
import { codeMessage } from "#lib/errors.ts";
import LineupNameForm from "./LineupNameForm.svelte";

const field = () => screen.getByLabelText("Festival name");
const saveButton = () => screen.getByRole("button", { name: "Save" });
const echo = () => vi.fn(async (lineupName: string | null) => ({ lineupName }));

test("saves the name, trimmed, and says voting waits for everyone", async () => {
  const save = echo();
  render(LineupNameForm, { name: null, save });
  await userEvent.type(field(), "  Anapalooza ");
  await userEvent.click(saveButton());
  expect(save).toHaveBeenCalledWith("Anapalooza");
  const status = await screen.findByRole("status");
  expect(status.textContent).toContain("Saved.");
  expect(status.textContent).toContain("Voting opens once everyone's done");
  // Saved as it is: nothing to save again until it changes.
  expect(saveButton()).toHaveProperty("disabled", true);
  expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
});

test("Skip saves no name", async () => {
  const save = echo();
  render(LineupNameForm, { name: null, save });
  await userEvent.click(screen.getByRole("button", { name: "Skip" }));
  expect(save).toHaveBeenCalledWith(null);
  expect((await screen.findByRole("status")).textContent).toContain("Skipped.");
});

test("an emptied field clears the name", async () => {
  const save = echo();
  render(LineupNameForm, { name: "Anapalooza", save });
  expect(field()).toHaveProperty("value", "Anapalooza");
  await userEvent.clear(field());
  await userEvent.click(saveButton());
  expect(save).toHaveBeenCalledWith(null);
});

test("refuses invisible characters without calling the API", async () => {
  const save = vi.fn();
  render(LineupNameForm, { name: null, save });
  await userEvent.type(field(), "Ana\u200bFest");
  await userEvent.click(saveButton());
  expect(save).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toContain("characters it can't show");
});

test("shows why saving failed", async () => {
  const save = vi.fn(async () => {
    throw apiError(409, "naming_closed");
  });
  render(LineupNameForm, { name: null, save });
  await userEvent.type(field(), "Too late");
  await userEvent.click(saveButton());
  expect((await screen.findByRole("alert")).textContent).toContain(codeMessage("naming_closed"));
});
