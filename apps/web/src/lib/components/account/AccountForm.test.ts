import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import AccountForm from "./AccountForm.svelte";

const account = {
  username: "ana",
  email: "ana@example.com",
  displayName: "Ana",
  color: null,
  isAdmin: false,
};

function setup() {
  const save = vi.fn(async () => {});
  const signOut = vi.fn(async () => {});
  render(AccountForm, { account, save, signOut });
  return { save, signOut };
}

test("shows the account, and saves a new name", async () => {
  const { save } = setup();
  expect(screen.getByText("ana")).toBeTruthy();
  expect(screen.getByText("(ana@example.com)")).toBeTruthy();

  const name = screen.getByLabelText<HTMLInputElement>("Your name");
  expect(name.value).toBe("Ana");
  await userEvent.clear(name);
  await userEvent.type(name, " Ana B ");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(save).toHaveBeenCalledWith({ displayName: "Ana B", color: null });
  expect(screen.getByRole("status").textContent).toBe("Saved");
});

test("clears the name when it's left empty", async () => {
  const { save } = setup();
  await userEvent.clear(screen.getByLabelText("Your name"));
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenCalledWith({ displayName: null, color: null });
});

test("saves the color picked, with the name", async () => {
  const { save } = setup();
  const colors = screen.getByRole("radiogroup", { name: "Your color" });
  expect(colors.querySelector("[data-state=checked]")).toBeNull();
  await userEvent.click(screen.getByRole("radio", { name: "Teal" }));
  expect(screen.getByRole("radio", { name: "Teal" }).getAttribute("aria-checked")).toBe("true");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenCalledWith({ displayName: "Ana", color: "teal" });
});

test("signs out", async () => {
  const { signOut } = setup();
  await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(signOut).toHaveBeenCalled();
});
