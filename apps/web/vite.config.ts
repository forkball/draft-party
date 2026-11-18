import adapter from "@sveltejs/adapter-vercel";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

/** Where `pnpm --filter server dev` listens. */
const LOCAL_API = "http://localhost:8080";

/**
 * Whether to build the draft fixtures page (`/dev/draft`). Vercel sets `VERCEL_ENV`
 * when it builds, and previews can't reach a live draft. Production never has it.
 */
const DRAFT_FIXTURES = process.env.VERCEL_ENV === "preview";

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
  },
  server: {
    proxy: {
      "/api": LOCAL_API,
      "/socket.io": { target: LOCAL_API, ws: true },
    },
  },
});
