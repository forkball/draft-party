import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { ApiError } from "#lib/api/client.ts";
import { goto, pageUrl, signedIn } from "#lib/fixtures/app.ts";
import Page from "./+page.svelte";

const { checkReset, resetPassword, signedInTo } = vi.hoisted(() => ({
  checkReset: vi.fn(),
  resetPassword: vi.fn(),
  signedInTo: vi.fn(),
}));

vi.mock("$app/navigation", () => import("#lib/fixtures/app.ts"));
vi.mock("$app/state", () => import("#lib/fixtures/app.ts"));
vi.mock("#lib/api/endpoints.ts", () => ({ account: () => ({ checkReset, resetPassword }) }));
vi.mock("#lib/session/account.svelte.ts", () => ({
  accountState: { account: null, signedIn: signedInTo },
}));

const expired = () => new ApiError(410, "reset_link_expired", "expired");

beforeEach(() => {
  goto.mockReset();
  signedInTo.mockReset();
  checkReset.mockReset().mockResolvedValue(undefined);
  resetPassword.mockReset().mockResolvedValue(signedIn);
  pageUrl.current = new URL("https://draft.example/reset-password?token=abc");
});

test("sets the password with the link's token, signs in and goes home", async () => {
  render(Page);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("New password"), "a new password");
  await user.click(screen.getByRole("button", { name: "Set password and sign in" }));

  await vi.waitFor(() => expect(goto).toHaveBeenCalledWith("/"));
  expect(checkReset).toHaveBeenCalledWith("abc");
  expect(resetPassword).toHaveBeenCalledWith({ token: "abc", password: "a new password" });
  expect(signedInTo).toHaveBeenCalledWith(signedIn.token, signedIn.me);
});

test("offers a new link, without a form, when the link has expired", async () => {
  checkReset.mockRejectedValue(expired());
  render(Page);
  expect(await screen.findByText(/That link has expired/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Send a new link" }).getAttribute("href")).toBe(
    "/forgot-password",
  );
  expect(screen.queryByLabelText("New password")).toBeNull();
});

test("says so when the link runs out between opening it and submitting", async () => {
  resetPassword.mockRejectedValue(expired());
  render(Page);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("New password"), "a new password");
  await user.click(screen.getByRole("button", { name: "Set password and sign in" }));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    expect.stringMatching(/That link has expired/),
  );
  expect(goto).not.toHaveBeenCalled();
});
