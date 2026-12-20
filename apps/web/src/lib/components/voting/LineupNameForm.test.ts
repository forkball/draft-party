import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { apiError } from "#lib/fixtures/api.ts";
import { codeMessage } from "#lib/errors.ts";
import LineupNameForm from "./LineupNameForm.svelte";

const field = () => screen.getByLabelText("Name your festival");
const saveButton = () => screen.getByRole("button", { name: "Save" });

test("saves the name, trimmed, and says so", async () => {
  const save = vi.fn(async (lineupName: string | null) => ({ lineupName }));
  render(LineupNameForm, { name: null, save });
  expect(saveButton()).toHaveProperty("disabled", true);

  await userEvent.type(field(), "  Anapalooza ");
  await userEvent.click(saveButton());
  expect(save).toHaveBeenCalledWith("Anapalooza");
  expect((await screen.findByRole("status")).textContent).toContain("Saved");
});

test("an emptied field clears the name", async () => {
  const save = vi.fn(async (lineupName: string | null) => ({ lineupName }));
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
    throw apiError(409, "voting_closed");
  });
  render(LineupNameForm, { name: null, save });
  await userEvent.type(field(), "Too late");
  await userEvent.click(saveButton());
  expect((await screen.findByRole("alert")).textContent).toContain(codeMessage("voting_closed"));
});
