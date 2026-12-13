import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { expect, test } from "vitest";
import Field from "./Field.svelte";

test("labels the control that has its id", () => {
  render(Field, {
    id: "name",
    label: "Your name",
    children: createRawSnippet(() => ({ render: () => `<input id="name" />` })),
  });
  expect(screen.getByLabelText("Your name").id).toBe("name");
});
