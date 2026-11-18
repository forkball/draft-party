import { expect, test } from "@playwright/test";

test("a guest signs up and keeps their room, signs out, and signs back in", async ({ page }) => {
  const username = `e2e${Date.now() % 1e9}`;

  // A guest creates a room.
  await page.goto("/");
  await page.getByRole("button", { name: "Create a room" }).click();
  await page.getByLabel("Your name").fill("Ana");
  await page.getByRole("button", { name: "Create room" }).click();
  await expect(page).toHaveURL(/\/r\/[A-Z0-9]{6}$/);
  const code = page.url().split("/r/")[1]!;

  // They sign up, and the room comes with them.
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`${username}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "Account" })).toBeVisible();
  await expect(page.getByText(code)).toBeVisible();

  // Signing out leaves a fresh guest, without the room.
  await page.getByRole("link", { name: "Account" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  // The account page shows its guest view for a moment before going home.
  await expect(page).toHaveURL(/\/$/);
  const nav = page.getByRole("navigation", { name: "Site" });
  await expect(nav.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText(code)).toHaveCount(0);

  // A wrong password says so; the right one, with the email, brings the room back.
  await nav.getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByLabel("Username or email").fill(username);
  await page.getByLabel("Password").fill("wrong password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText(/isn't right/);

  await page.getByLabel("Username or email").fill(`${username.toUpperCase()}@EXAMPLE.COM`);
  await page.getByLabel("Password").fill("correct horse");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(code)).toBeVisible();
});
