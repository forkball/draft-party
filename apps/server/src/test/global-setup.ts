import type { TestProject } from "vitest/node";
import { createDatabase, databaseName, dropDatabase, migrate } from "./databases.ts";

declare module "vitest" {
  export interface ProvidedContext {
    /** A migrated database that test files copy, or null when DATABASE_URL is unset. */
    templateDatabase: string | null;
  }
}

/**
 * Migrates one template database per test run. Each test file that needs a
 * database copies it (see `useTestDatabase`), so files never see each other's rows.
 */
export default async function setup(project: TestProject) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.warn(
      "\n  DATABASE_URL is not set: skipping the database tests.\n" +
        "  Run `pnpm db:up` and set DATABASE_URL in .env to run them.\n",
    );
    project.provide("templateDatabase", null);
    return;
  }

  const templateUrl = await createDatabase(url);
  await migrate(templateUrl);
  const template = databaseName(templateUrl);
  project.provide("templateDatabase", template);

  return () => dropDatabase(url, template);
}
