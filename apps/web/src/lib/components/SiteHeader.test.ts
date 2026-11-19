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

test("links to feedback, and nothing that belongs to one theme", () => {
  render(SiteHeader, { accountLoaded: true });
  expect(screen.getByRole("link", { name: "Feedback" }).getAttribute("href")).toBe("/submissions");
  expect(screen.queryByRole("link", { name: "Artists" })).toBeNull();
});

test("offers to sign in to a guest, once it knows", () => {
  const { rerender } = render(SiteHeader, { accountLoaded: false });
  expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();

  rerender({ accountLoaded: true });
  expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
});

test("links a signed-in player to their account", () => {
  render(SiteHeader, {
    accountLoaded: true,
    account: { username: "ana", email: "ana@example.com", displayName: "Ana", isAdmin: false },
  });
  expect(screen.getByRole("link", { name: "Account" }).getAttribute("href")).toBe("/account");
});

test("hides the links when asked, but keeps the title", () => {
  render(SiteHeader, { accountLoaded: true, nav: false });
  expect(screen.getByRole("link", { name: "Draft Party" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Feedback" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
});

test("links an admin to the review page, and nobody else", () => {
  const account = { username: "ana", email: "ana@example.com", displayName: null };
  const { rerender } = render(SiteHeader, {
    accountLoaded: true,
    account: { ...account, isAdmin: false },
  });
  expect(screen.queryByRole("link", { name: "Review" })).toBeNull();

  rerender({ accountLoaded: true, account: { ...account, isAdmin: true } });
  expect(screen.getByRole("link", { name: "Review" }).getAttribute("href")).toBe(
    "/admin/submissions",
  );
});
