import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { goto, pageUrl, signedIn } from "#lib/fixtures/app.ts";
import Page from "./+page.svelte";

const { signIn } = vi.hoisted(() => ({ signIn: vi.fn() }));

vi.mock("$app/navigation", () => import("#lib/fixtures/app.ts"));
vi.mock("$app/state", () => import("#lib/fixtures/app.ts"));
vi.mock("#lib/api/endpoints.ts", () => ({ account: () => ({ signIn }) }));
vi.mock("#lib/session/account.svelte.ts", () => ({
  accountState: { account: null, signedIn: vi.fn() },
}));

beforeEach(() => {
  goto.mockReset();
  signIn.mockReset().mockResolvedValue(signedIn);
});

async function signInAt(search: string) {
  pageUrl.current = new URL(`https://draft.example/sign-in${search}`);
  const { unmount } = render(Page);
  const user = userEvent.setup();
  const login = await screen.findByLabelText("Username or email");
  await vi.waitFor(() => expect(login.hasAttribute("disabled")).toBe(false));
  const link = screen.getByRole("link", { name: "Create an account" }).getAttribute("href");
  await user.type(login, "ana");
  await user.type(screen.getByLabelText("Password"), "correct horse");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  await vi.waitFor(() => expect(goto).toHaveBeenCalled());
  unmount();
  return { to: goto.mock.calls[0]?.[0] as string, link };
}

test("goes back to the room's vote page when it came to save one", async () => {
  expect(await signInAt("?room=k7mpq2")).toEqual({
    to: "/vote/K7MPQ2",
    link: "/sign-up?room=K7MPQ2",
  });
});

test("goes home otherwise, and for anything that isn't a room code", async () => {
  for (const search of ["", "?room=//evil.example", "?room=/admin"]) {
    expect(await signInAt(search)).toEqual({ to: "/", link: "/sign-up" });
    goto.mockReset();
  }
});

test("says so, and waits, when the guest's rooms couldn't be moved", async () => {
  signIn.mockResolvedValue({ ...signedIn, guestRoomsMoved: false });
  pageUrl.current = new URL("https://draft.example/sign-in?room=K7MPQ2");
  render(Page);
  const user = userEvent.setup();
  const login = await screen.findByLabelText("Username or email");
  await vi.waitFor(() => expect(login.hasAttribute("disabled")).toBe(false));
  await user.type(login, "ana");
  await user.type(screen.getByLabelText("Password"), "correct horse");
  await user.click(screen.getByRole("button", { name: "Sign in" }));

  expect(await screen.findByText(/your guest rooms didn't come with you/)).toBeTruthy();
  expect(goto).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "Continue" }).getAttribute("href")).toBe("/vote/K7MPQ2");
});
