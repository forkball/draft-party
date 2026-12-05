import { expect, test, type Browser, type Page } from "@playwright/test";

// Each player is a separate browser context: their own storage, so their own guest.
// The API allows 10 new guests per IP per minute, so keep the count per run low:
// running the tests again right away against the same API gets rate limited.
async function player(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  return context.newPage();
}

test("create a room, a friend joins, both see each other, and the owner controls the lobby", async ({
  browser,
}) => {
  const owner = await player(browser);
  const friend = await player(browser);

  // The owner's first visit gets a guest token, and the lists show their empty states.
  await owner.goto("/");
  await expect(owner.getByText("You're not in any rooms right now.")).toBeVisible();

  await owner.getByRole("button", { name: "Create a room" }).click();
  await owner.getByLabel("Your name").fill("Ana");
  await owner.getByRole("button", { name: "Create room" }).click();
  await expect(owner).toHaveURL(/\/r\/[A-Z0-9]{6}$/);
  const code = owner.url().split("/r/")[1]!;
  await expect(owner.getByText(code, { exact: true })).toBeVisible();

  // The friend joins by typing the code on the home page.
  await friend.goto("/");
  await friend.getByRole("button", { name: "Join a room" }).click();
  await friend.getByLabel("Room code").fill(code.toLowerCase());
  await friend.getByRole("button", { name: "Join", exact: true }).click();
  await expect(friend.getByRole("heading", { name: "Join this room" })).toBeVisible();

  // Ana's name is taken, ignoring case.
  await friend.getByLabel("Your name").fill("ana");
  await friend.getByRole("button", { name: "Join" }).click();
  await expect(friend.getByRole("alert")).toHaveText(/already has that name/);

  await friend.getByLabel("Your name").fill("Ben");
  await friend.getByRole("button", { name: "Join" }).click();

  // Both see both players. The owner's page picks Ben up without a reload.
  for (const page of [owner, friend]) {
    await expect(page.getByRole("listitem").filter({ hasText: "Ana" })).toContainText("Owner");
    await expect(page.getByRole("listitem").filter({ hasText: "Ben" })).toBeVisible();
  }

  // Only the owner gets editable settings and the Start button.
  await expect(friend.getByRole("button", { name: "Start the draft" })).toHaveCount(0);
  await expect(friend.getByRole("button", { name: "Save settings" })).toHaveCount(0);
  await expect(owner.getByRole("button", { name: "Save settings" })).toBeVisible();

  // Ben says he's ready, and the owner sees it.
  const benRow = owner.getByRole("listitem").filter({ hasText: "Ben" });
  await expect(benRow).toContainText("Not ready");
  await friend.getByRole("button", { name: "I'm ready" }).click();
  await expect(benRow).toContainText("Ready");
  await expect(benRow).not.toContainText("Not ready");

  // Each gets a color, and Ben picks another: the owner sees it, it's taken for her, and
  // Ben stays ready.
  const swatch = (row: typeof benRow) => row.locator("[data-color]");
  await expect(swatch(owner.getByRole("listitem").filter({ hasText: "Ana" }))).toHaveAttribute(
    "data-color",
    "blue",
  );
  await expect(swatch(benRow)).toHaveAttribute("data-color", "orange");
  await friend.getByRole("radio", { name: "Teal" }).click();
  await expect(friend.getByRole("radio", { name: "Teal" })).toBeChecked();
  await expect(swatch(benRow)).toHaveAttribute("data-color", "teal");
  await expect(owner.getByRole("radio", { name: "Teal, Ben's" })).toBeDisabled();
  await expect(benRow).not.toContainText("Not ready");

  // The owner's settings changes reach the other players, and clear their ready.
  await expect(friend.getByText("$30", { exact: true })).toBeVisible();
  await expect(friend.getByText(/lineup with \$30\./)).toBeVisible();
  await expect(friend.getByText("Any genre")).toBeVisible();
  await owner.getByLabel(/Budget/).fill("75");
  await owner.getByRole("button", { name: "Jazz" }).click();
  await owner.getByRole("button", { name: "Hip-hop" }).click();
  await owner.getByRole("button", { name: "Save settings" }).click();
  await expect(owner.getByRole("button", { name: "Save settings" })).toBeDisabled();
  await expect(friend.getByText("$75", { exact: true })).toBeVisible();
  await expect(friend.getByText(/lineup with \$75\./)).toBeVisible();
  await expect(friend.getByText("Hip-hop, Jazz")).toBeVisible();
  await expect(benRow).toContainText("Not ready");
  await expect(owner.getByText("Waiting for Ben to be ready.")).toBeVisible();
  await expect(owner.getByRole("button", { name: "Start the draft" })).toBeDisabled();

  // Once everyone's ready, with the live connection up, the owner can start.
  await friend.getByRole("button", { name: "I'm ready" }).click();
  await expect(owner.getByRole("button", { name: "Start the draft" })).toBeEnabled();

  // The room shows up in the friend's rooms on the home page.
  await friend.goto("/");
  await expect(friend.getByRole("link", { name: new RegExp(code) })).toBeVisible();
});

test("an unknown room code says so", async ({ page }) => {
  await page.goto("/r/ZZZZZZ");
  await expect(page.getByRole("alert")).toHaveText(/no room with that code/);
});
