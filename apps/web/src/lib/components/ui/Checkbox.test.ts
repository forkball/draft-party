import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { text } from "#lib/fixtures/snippets.ts";
import Checkbox from "./Checkbox.svelte";

test("is labelled by its text, and checks when clicked", async () => {
  render(Checkbox, { children: text("In the catalog") });
  const box = screen.getByRole<HTMLInputElement>("checkbox", { name: "In the catalog" });
  expect(box.checked).toBe(false);
  await userEvent.click(screen.getByText("In the catalog"));
  expect(box.checked).toBe(true);
});
