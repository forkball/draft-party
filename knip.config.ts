import type { KnipConfig } from "knip";

export default {
  workspaces: {
    "apps/web": {
      // SvelteKit loads it by name to declare the app's environment variables.
      entry: ["src/env.ts"],
    },
    "apps/server": {
      ignoreDependencies: [
        // Named as a string in the logger's transport, so no import shows it.
        "pino-pretty",
        // Imported by @draft/catalog, which the build bundles in while leaving npm packages
        // external, so the image installs it as the server's own dependency.
        "yaml",
      ],
    },
  },
  ignoreIssues: {
    // pgtyped writes a type for every query and its parameters, used or not, on each `db:types`.
    "apps/server/src/db/queries/*.queries.ts": ["types"],
    // shadcn-svelte's barrels, from its CLI. Svelte templates use them as namespaces
    // (`Card.Root`), which knip doesn't follow, and the unused members are the CLI's to keep.
    "apps/web/src/lib/components/ui/*/index.ts": ["exports", "types", "nsExports", "nsTypes"],
  },
} satisfies KnipConfig;
