import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import HydrationProbe from "../fixtures/HydrationProbe.svelte";

test("is done once the component is in the browser", () => {
  render(HydrationProbe);
  expect(screen.getByText("hydrated")).toBeTruthy();
});
