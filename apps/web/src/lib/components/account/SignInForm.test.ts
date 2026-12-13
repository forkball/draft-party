import type { AuthResponse } from "@draft/api";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { apiError } from "../../fixtures/api.ts";
import SignInForm from "./SignInForm.svelte";
import SignUpForm from "./SignUpForm.svelte";

const result: AuthResponse = {
  token: "t",
  me: {
    playerId: "p1",
    account: {
      username: "ana",
      email: "ana@example.com",
      displayName: null,
      color: null,
      isAdmin: false,
    },
  },
};

test("signs in with a username or email and a password", async () => {
  const signIn = vi.fn(async () => result);
  const onsignedin = vi.fn();
  render(SignInForm, { signIn, onsignedin });

  await userEvent.type(screen.getByLabelText("Username or email"), "ana");
  await userEvent.type(screen.getByLabelText("Password"), "correct horse");
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

  expect(signIn).toHaveBeenCalledWith({ login: "ana", password: "correct horse" });
  expect(onsignedin).toHaveBeenCalledWith(result);
});

test("says when the details are wrong, and lets the player try again", async () => {
  const signIn = vi.fn(() => Promise.reject(apiError(400, "invalid_credentials")));
  render(SignInForm, { signIn, onsignedin: vi.fn() });

  await userEvent.type(screen.getByLabelText("Username or email"), "ana");
  await userEvent.type(screen.getByLabelText("Password"), "wrong one");
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/isn't right/);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Sign in" }).disabled).toBe(false);
});

test("signs up with a username, an email and a password", async () => {
  const signUp = vi.fn(async () => result);
  const onsignedin = vi.fn();
  render(SignUpForm, { signUp, onsignedin });

  await userEvent.type(screen.getByLabelText("Username"), "ana");
  await userEvent.type(screen.getByLabelText("Email"), "ana@example.com");
  await userEvent.type(screen.getByLabelText("Password"), "correct horse");
  await userEvent.click(screen.getByRole("button", { name: "Create account" }));

  expect(signUp).toHaveBeenCalledWith({
    username: "ana",
    email: "ana@example.com",
    password: "correct horse",
  });
  expect(onsignedin).toHaveBeenCalledWith(result);
});

test.each([
  { code: "username_taken", message: /username is taken/ },
  { code: "email_taken", message: /already an account with that email/ },
] as const)("explains $code", async ({ code, message }) => {
  render(SignUpForm, {
    signUp: vi.fn(() => Promise.reject(apiError(409, code))),
    onsignedin: vi.fn(),
  });

  await userEvent.type(screen.getByLabelText("Username"), "ana");
  await userEvent.type(screen.getByLabelText("Email"), "ana@example.com");
  await userEvent.type(screen.getByLabelText("Password"), "correct horse");
  await userEvent.click(screen.getByRole("button", { name: "Create account" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(message);
});
