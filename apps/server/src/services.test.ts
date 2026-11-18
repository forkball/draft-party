import { CatalogError } from "@draft/catalog";
import { expect, test } from "vitest";
import { describeWithDatabase, useTestDatabase } from "./test/database.ts";
import { createTestServices, UNREACHABLE_DATABASE_URL } from "./test/services.ts";

// The catalog package reads no environment variables, so CATALOG_PATH only
// reaches the import through the config. The catalog reads the import before
// it touches the database, so this needs none.
test("the catalog imports the file CATALOG_PATH names", async () => {
  const services = createTestServices(UNREACHABLE_DATABASE_URL, {
    CATALOG_PATH: "/nonexistent/artists.yml",
  });
  try {
    const error = await services.catalog.getArtists().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CatalogError);
    expect((error as CatalogError).path).toBe("/nonexistent/artists.yml");
  } finally {
    await services.close();
  }
});

describeWithDatabase("without CATALOG_PATH", () => {
  const db = useTestDatabase();

  test("the catalog imports the committed file", async () => {
    const services = createTestServices(db.url);
    try {
      expect((await services.catalog.getArtists()).length).toBeGreaterThan(0);
    } finally {
      await services.close();
    }
  });
});
