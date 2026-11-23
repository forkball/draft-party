import { expect, type Page } from "@playwright/test";

/** Picks an item from the site menu, the header's links. */
export async function fromMenu(page: Page, item: string) {
  // A prerendered page shows the button before it hydrates, and a click then does nothing.
  await expect(async () => {
    await page.getByRole("button", { name: "Menu" }).click();
    await expect(page.getByRole("menu")).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await page.getByRole("menuitem", { name: item }).click();
}
