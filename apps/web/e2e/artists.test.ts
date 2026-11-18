import { expect, test } from "@playwright/test";

test("browse the artists and suggest moving one to another tier", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Browse the artists" }).click();
  await expect(page.getByRole("heading", { name: "Artists", level: 1 })).toBeVisible();

  await page.getByLabel("Find an artist").fill("radiohead");
  await page.getByRole("link", { name: "Suggest a change to Radiohead" }).click();
  await expect(page).toHaveURL(/\/artists\/suggest\/radiohead$/);
  await expect(page.getByRole("combobox", { name: "Artist" })).toContainText("Radiohead");

  await page.getByLabel("5. Opener").click();
  await page.getByLabel("Why? (optional)").fill("An end-to-end test");
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(page.getByRole("status")).toContainText("Thanks!");
});

test("an artist that's already in the catalog can't be added again", async ({ page }) => {
  await page.goto("/artists/suggest");
  await page.getByLabel("Artist name").fill("radiohead");
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(page.getByRole("alert")).toHaveText(/already in the catalog/);
});
