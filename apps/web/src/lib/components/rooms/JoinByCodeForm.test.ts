import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import JoinByCodeForm from "./JoinByCodeForm.svelte";

test("goes to the room, accepting lowercase and spaces", async () => {
  const onjoin = vi.fn();
  render(JoinByCodeForm, { onjoin });

  await userEvent.type(screen.getByLabelText("Room code"), " k7mpq2 ");
  await userEvent.click(screen.getByRole("button", { name: "Join" }));

  expect(onjoin).toHaveBeenCalledWith("K7MPQ2");
});

test("explains what a code looks like when it isn't one", async () => {
  const onjoin = vi.fn();
  render(JoinByCodeForm, { onjoin });

  await userEvent.type(screen.getByLabelText("Room code"), "hello");
  await userEvent.click(screen.getByRole("button", { name: "Join" }));

  expect(screen.getByRole("alert").textContent).toMatch(/6 letters and numbers/);
  expect(onjoin).not.toHaveBeenCalled();
});
