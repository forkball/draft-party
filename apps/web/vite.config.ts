import adapter from "@sveltejs/adapter-vercel";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

/**
 * Whether to build the draft fixtures page (`/dev/draft`). Vercel sets `VERCEL_ENV`
 * when it builds, and previews can't reach a live draft. Production never has it.
 */
const DRAFT_FIXTURES = process.env.VERCEL_ENV === "preview";

/**
 * The production site's origin, for the absolute URLs link previews need. Vercel sets
 * `VERCEL_PROJECT_PRODUCTION_URL` (a custom domain when there is one) in every build, previews
 * included.
 */
const SITE_ORIGIN = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:5173";

export default defineConfig({
  // SvelteKit finds src/ and tsconfig.json from here, even when Vitest runs from the repo root.
  root: import.meta.dirname,
  plugins: [
    tailwindcss(),
    sveltekit({
      compilerOptions: {
        // Runes mode for our components; libraries keep their own setting.
        runes: ({ filename }) =>
          filename.split(/[/\\]/).includes("node_modules") ? undefined : true,
      },
      // Functions run next to the API (Fly, iad) and the database (Supabase, us-east-1).
      adapter: adapter({ regions: ["iad1"] }),
      // Share the repo root's .env with the server.
      env: { dir: "../.." },
    }),
  ],
  define: {
    __DRAFT_FIXTURES__: JSON.stringify(DRAFT_FIXTURES),
    __SITE_ORIGIN__: JSON.stringify(SITE_ORIGIN),
  },
});
