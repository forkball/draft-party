import { loadResults } from "#lib/results/load.ts";
import type { PageServerLoad } from "./$types";

// The lineups render on the server, for link previews. The ballot and the
// standings load in the browser, with the guest token.
export const load: PageServerLoad = ({ params, fetch }) => loadResults(fetch, params.code);
