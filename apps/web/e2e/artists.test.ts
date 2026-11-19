import { expect, test } from "@playwright/test";

test("browse the artists, suggest a tier change, and can't add one who's there", async ({
  page,
}) => {
  // Only the festival theme has artists, so nothing site-wide links here: drafts do.
  await page.goto("/festival/artists");
  await expect(page.getByRole("heading", { name: "Festival artists", level: 1 })).toBeVisible();

  await page.getByLabel("Find an artist").fill("radiohead");
  await page.getByRole("link", { name: "Suggest a change to Radiohead" }).click();
  await expect(page).toHaveURL(/\/artists\/suggest\/radiohead$/);
  await expect(page.getByRole("combobox", { name: "Artist" })).toContainText("Radiohead");

  await page.getByLabel("5. Opener").click();
  await page.getByLabel("Why? (optional)").fill("An end-to-end test");
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(page.getByRole("status")).toContainText("Thanks!");

  // Adding an artist who's already in the catalog says so.
  await page.goto("/festival/artists/suggest");
  await page.getByLabel("Artist name").fill("radiohead");
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(page.getByRole("alert")).toHaveText(/already in the catalog/);
});
