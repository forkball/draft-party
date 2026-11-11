import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import SiteHeader from "./SiteHeader.svelte";

test("links the title to the home page", () => {
  render(SiteHeader);
  expect(screen.getByRole("link", { name: "Draft Party" }).getAttribute("href")).toBe("/");
});

test("shows a custom title", () => {
  render(SiteHeader, { title: "Friday draft" });
  expect(screen.getByRole("link").textContent).toBe("Friday draft");
});
