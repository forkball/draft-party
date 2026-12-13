import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import NumberField from "./NumberField.svelte";

test("shows the singular unit beside 1, and the plural otherwise", async () => {
  render(NumberField, {
    label: "Voting window",
    unit: "hours",
    unitOne: "hour",
    min: 1,
    max: 9,
    value: 1,
  });
  expect(screen.getByText("hour")).toBeTruthy();

  const input = screen.getByLabelText("Voting window");
  await userEvent.clear(input);
  await userEvent.type(input, "3");
  expect(screen.getByText("hours")).toBeTruthy();
});

test("keeps one unit when there's no singular", () => {
  render(NumberField, { label: "Bid countdown", unit: "sec", min: 1, max: 9, value: 1 });
  expect(screen.getByText("sec")).toBeTruthy();
});
