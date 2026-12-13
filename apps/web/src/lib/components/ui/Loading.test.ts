import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import Loading from "./Loading.svelte";

test("shows a spinner, and tells screen readers what's loading", () => {
  render(Loading, { label: "Loading rooms…" });
  const status = screen.getByRole("status");
  expect(status.querySelector("svg")).not.toBeNull();
  expect(status.textContent?.trim()).toBe("Loading rooms…");
});

test("shows the label as text without the spinner", () => {
  render(Loading, { spinner: false });
  const status = screen.getByRole("status");
  expect(status.querySelector("svg")).toBeNull();
  expect(status.textContent).toBe("Loading…");
});
