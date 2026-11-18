import { error } from "@sveltejs/kit";
import type { PageLoad } from "./$types";

// The draft screen's fixtures, for trying it out in development and in Vercel's
// preview builds, which can't reach a live draft. Production builds compile the
// import away, so none of it ships there: the route is only a 404.
export const ssr = false;

export const load: PageLoad =
  import.meta.env.DEV || __DRAFT_FIXTURES__
    ? async () => ({
        Fixtures: (await import("#lib/components/draft/DraftFixtures.svelte")).default,
      })
    : () => error(404, "Not found");
