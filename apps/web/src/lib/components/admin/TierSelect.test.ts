import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import TierSelect from "./TierSelect.svelte";

test("offers every tier by number and name", () => {
  render(TierSelect, { "aria-label": "Tier", value: "2" });
  const select = screen.getByRole<HTMLSelectElement>("combobox", { name: "Tier" });
  expect([...select.options].map((option) => option.text)).toEqual([
    "1. Headliner",
    "2. Sub-headliner",
    "3. Mid-card",
    "4. Undercard",
    "5. Opener",
  ]);
  expect(select.value).toBe("2");
});
