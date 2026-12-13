import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import ToggleGroup from "./ToggleGroup.svelte";

const props = (overrides = {}) => ({
  values: ["a", "b", "c"],
  chosen: ["b"],
  label: (value: string | number) => String(value).toUpperCase(),
  onpick: vi.fn(),
  ...overrides,
});

test("shows which values are on, and reports the one picked", async () => {
  const onpick = vi.fn();
  render(ToggleGroup, props({ onpick }));
  expect(screen.getByRole("button", { name: "B" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button", { name: "A" }).getAttribute("aria-pressed")).toBe("false");

  await userEvent.click(screen.getByRole("button", { name: "C" }));
  expect(onpick).toHaveBeenCalledWith("c");
});

test("disables the values it's told to", () => {
  render(ToggleGroup, props({ disabled: (value: string | number) => value === "a" }));
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "A" }).disabled).toBe(true);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "B" }).disabled).toBe(false);
});
