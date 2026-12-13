import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import SiteHeader from "./SiteHeader.svelte";

test("links the title to the home page", () => {
  render(SiteHeader);
  expect(screen.getByRole("link", { name: "Draft Party" }).getAttribute("href")).toBe("/");
});

test("shows a custom title", () => {
  render(SiteHeader, { title: "Friday draft" });
  expect(screen.getByRole("link", { name: "Friday draft" }).getAttribute("href")).toBe("/");
});

test("puts its links in a menu", () => {
  render(SiteHeader, { accountLoaded: true });
  expect(screen.getByRole("button", { name: "Menu" })).toBeTruthy();
  // The links are in the menu, not the bar.
  expect(screen.queryByRole("link", { name: "Feedback" })).toBeNull();
});

test("hides the menu when asked, but keeps the title", () => {
  render(SiteHeader, { accountLoaded: true, nav: false });
  expect(screen.getByRole("link", { name: "Draft Party" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
});
