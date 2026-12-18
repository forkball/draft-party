import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import Page from "./+page.svelte";

const { forgotPassword } = vi.hoisted(() => ({ forgotPassword: vi.fn() }));

vi.mock("$app/state", () => import("#lib/fixtures/app.ts"));
vi.mock("#lib/api/endpoints.ts", () => ({ account: () => ({ forgotPassword }) }));
vi.mock("#lib/session/account.svelte.ts", () => ({ accountState: { account: null } }));

test("asks for a link, and says where it went without saying whether the account exists", async () => {
  forgotPassword.mockResolvedValue(undefined);
  render(Page);
  const user = userEvent.setup();
  const login = await screen.findByLabelText("Username or email");
  await vi.waitFor(() => expect(login.hasAttribute("disabled")).toBe(false));
  await user.type(login, "ana");
  await user.click(screen.getByRole("button", { name: "Email me a link" }));

  expect(await screen.findByText(/If that matches an account/)).toBeTruthy();
  expect(forgotPassword).toHaveBeenCalledWith({ login: "ana" });
  expect(screen.queryByLabelText("Username or email")).toBeNull();
});
