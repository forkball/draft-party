import { expect, test } from "@playwright/test";
import { fromMenu } from "./menu.ts";

test("browse the artists, suggest a tier change, and can't add one who's there", async ({
  page,
}) => {
  // Submissions are theme-neutral: the festival theme's catalog is one section.
  await page.goto("/");
  await fromMenu(page, "Feedback");
  await expect(page.getByRole("heading", { name: "Submissions", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: /An artist is in the wrong tier/ }).click();
  await expect(page.getByRole("heading", { name: "Festival artists", level: 1 })).toBeVisible();

  await page.getByLabel("Find an artist").fill("radiohead");
  await page.getByRole("link", { name: "Suggest a change to Radiohead" }).click();
  await expect(page).toHaveURL(/\/artists\/suggest\/radiohead$/);
  await expect(page.getByRole("combobox", { name: "Artist" })).toHaveValue("Radiohead");

  await page.getByLabel("5. Opener").click();
  await page.getByLabel("Why? (optional)").fill("An end-to-end test");
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(page.getByRole("status")).toContainText("Thanks!");

  // "Remove" and "Something else" open on their own kinds.
  await page.getByRole("link", { name: "All submissions" }).click();
  await page.getByRole("link", { name: /An artist shouldn't be here/ }).click();
  await expect(page.getByRole("radio", { name: "Remove an artist" })).toBeChecked();
  // The artist picker searches the catalog as you type.
  await page.getByRole("combobox", { name: "Artist" }).fill("radioh");
  await page.getByRole("option", { name: "Radiohead" }).click();
  await expect(page.getByRole("combobox", { name: "Artist" })).toHaveValue("Radiohead");
  await expect(page.getByRole("button", { name: "Send suggestion" })).toBeEnabled();
  await page.goBack();
  await page.getByRole("link", { name: /Something else/ }).click();
  await expect(page.getByRole("radio", { name: "Something else" })).toBeChecked();

  // Adding an artist who's already in the catalog says so.
  await page.goto("/festival/artists/suggest");
  await page.getByLabel("Artist name").fill("radiohead");
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(page.getByRole("alert")).toHaveText(/already in the catalog/);
});
