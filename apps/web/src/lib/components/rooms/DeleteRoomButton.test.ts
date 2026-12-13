import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import DeleteRoomButton from "./DeleteRoomButton.svelte";
import { apiError } from "../../fixtures/api.ts";

function renderButton(overrides: Record<string, unknown> = {}) {
  const props = {
    code: "K7MPQ2",
    drafting: true,
    deleteRoom: vi.fn(async () => {}),
    ondeleted: vi.fn(),
    ...overrides,
  };
  render(DeleteRoomButton, props);
  return props;
}

test("during the draft, the owner cancels it after confirming", async () => {
  const props = renderButton();

  await userEvent.click(screen.getByRole("button", { name: "Cancel draft" }));
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toMatch(/Cancel the draft in room K7MPQ2\?/);
  expect(dialog.textContent).toMatch(/stops for everyone/);
  expect(props.deleteRoom).not.toHaveBeenCalled();

  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel draft" }));
  expect(props.deleteRoom).toHaveBeenCalledOnce();
  expect(props.ondeleted).toHaveBeenCalledOnce();
});

test("keeping the draft going cancels nothing", async () => {
  const props = renderButton();

  await userEvent.click(screen.getByRole("button", { name: "Cancel draft" }));
  await userEvent.click(await screen.findByRole("button", { name: "Keep drafting" }));
  expect(props.deleteRoom).not.toHaveBeenCalled();
});

test("says why cancelling failed, like a draft that just finished", async () => {
  const props = renderButton({
    deleteRoom: vi.fn(() => Promise.reject(apiError(409, "draft_finished"))),
  });

  await userEvent.click(screen.getByRole("button", { name: "Cancel draft" }));
  await userEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel draft" }),
  );
  expect((await screen.findByRole("alert")).textContent).toMatch(/already finished/);
  expect(props.ondeleted).not.toHaveBeenCalled();
});
