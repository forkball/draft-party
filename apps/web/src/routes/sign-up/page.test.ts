import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { goto, pageUrl, signedIn } from "#lib/fixtures/app.ts";
import Page from "./+page.svelte";

const { signUp } = vi.hoisted(() => ({ signUp: vi.fn() }));

vi.mock("$app/navigation", () => import("#lib/fixtures/app.ts"));
vi.mock("$app/state", () => import("#lib/fixtures/app.ts"));
vi.mock("#lib/api/endpoints.ts", () => ({ account: () => ({ signUp }) }));
vi.mock("#lib/session/account.svelte.ts", () => ({
  accountState: { account: null, signedIn: vi.fn() },
}));

beforeEach(() => {
  goto.mockReset();
  signUp.mockReset().mockResolvedValue(signedIn);
});

async function signUpAt(search: string) {
  pageUrl.current = new URL(`https://draft.example/sign-up${search}`);
  const { unmount } = render(Page);
  const user = userEvent.setup();
  const username = await screen.findByLabelText("Username");
  await vi.waitFor(() => expect(username.hasAttribute("disabled")).toBe(false));
  const link = screen.getByRole("link", { name: "Sign in" }).getAttribute("href");
  await user.type(username, "ana");
  await user.type(screen.getByLabelText("Email"), "ana@example.com");
  await user.type(screen.getByLabelText("Password"), "correct horse");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  await vi.waitFor(() => expect(goto).toHaveBeenCalled());
  unmount();
  return { to: goto.mock.calls[0]?.[0] as string, link };
}

test("goes back to the room's vote page when it came to save one", async () => {
  expect(await signUpAt("?room=k7mpq2")).toEqual({
    to: "/vote/K7MPQ2",
    link: "/sign-in?room=K7MPQ2",
  });
});

test("goes home otherwise, and for anything that isn't a room code", async () => {
  for (const search of ["", "?room=//evil.example", "?room=/admin"]) {
    expect(await signUpAt(search)).toEqual({ to: "/", link: "/sign-in" });
    goto.mockReset();
  }
});
