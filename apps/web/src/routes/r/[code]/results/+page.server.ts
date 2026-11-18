import { loadResults } from "#lib/load-results.ts";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, fetch }) => loadResults(fetch, params.code);
