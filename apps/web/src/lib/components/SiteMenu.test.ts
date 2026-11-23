import type { AccountView } from "@draft/api";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import SiteMenu from "./SiteMenu.svelte";

const ana: AccountView = {
  username: "ana",
  email: "ana@example.com",
  displayName: "Ana",
  isAdmin: false,
};

async function open(props: {
  account?: AccountView | null;
  loaded?: boolean;
  signOut?: () => Promise<void>;
}) {
  render(SiteMenu, { account: null, loaded: true, signOut: async () => {}, ...props });
  // From the keyboard: bits-ui opens on pointer events jsdom doesn't fully support.
  screen.getByRole("button", { name: "Menu" }).focus();
  await userEvent.keyboard("{Enter}");
  // jsdom can't lay out the popup, so floating-ui leaves it `visibility: hidden`.
  return screen.findByRole("menu", { hidden: true });
}

const items = () =>
  screen
    .getAllByRole("menuitem", { hidden: true })
    .map((item) => [item.textContent?.trim(), item.getAttribute("href")]);

test("gives a signed-in player their account, settings, feedback and signing out", async () => {
  await open({ account: ana });

  expect(screen.getByText("Signed in as ana")).toBeTruthy();
  expect(items()).toEqual([
    ["Account", "/account"],
    ["Settings", "/account/settings"],
    ["Feedback", "/submissions"],
    ["Sign out", null],
  ]);
});

test("offers a guest feedback, signing in and signing up", async () => {
  await open({ account: null });

  expect(items()).toEqual([
    ["Feedback", "/submissions"],
    ["Sign in", "/sign-in"],
    ["Create an account", "/sign-up"],
  ]);
});

test("leaves out the account until it's known who this is", async () => {
  await open({ loaded: false });

  expect(items()).toEqual([["Feedback", "/submissions"]]);
});

test("signs out", async () => {
  const signOut = vi.fn(async () => {});
  await open({ account: ana, signOut });

  // Hidden elements have no accessible name, so find it by its text.
  screen.getByText("Sign out").focus();
  await userEvent.keyboard("{Enter}");
  expect(signOut).toHaveBeenCalledOnce();
});
